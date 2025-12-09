/**
 * Inverted Index Engine for LCSearch
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { AESEncryption } from '../crypto/AESEncryption.js';
import { KeyStorage } from '../crypto/KeyStorage.js';
import crypto from 'crypto';

export class InvertedIndex extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.encryption = null;
    this.keyStorage = null;
    this.indexPath = config.indexPath || './data/search/indexes';
    this.indexes = new Map(); // indexName -> index data
    this.segments = new Map(); // segmentId -> segment data
    this.initialized = false;
  }

  /**
   * Initialize inverted index engine
   */
  async initialize() {
    if (this.initialized) return;

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    // Initialize encryption
    this.keyStorage = new KeyStorage();
    await this.keyStorage.initialize();
    const encryptionKey = await this.keyStorage.getEncryptionKey('search-index');
    this.encryption = new AESEncryption(encryptionKey);

    // Load existing indexes
    await this.loadIndexes();

    this.initialized = true;
    console.log('✓ Inverted index engine initialized');
  }

  /**
   * Create a new index
   */
  async createIndex(indexName, options = {}) {
    await this.initialize();

    if (this.indexes.has(indexName)) {
      throw new Error(`Index ${indexName} already exists`);
    }

    const {
      fields = ['*'], // Fields to index (['*'] for all)
      analyzer = 'standard', // standard, keyword, whitespace
      encrypted = true
    } = options;

    const index = {
      name: indexName,
      fields,
      analyzer,
      encrypted,
      createdAt: new Date().toISOString(),
      documentCount: 0,
      termCount: 0,
      segments: []
    };

    this.indexes.set(indexName, index);
    await this.saveIndex(indexName, index);

    this.emit('index-created', { indexName });

    return index;
  }

  /**
   * Index a document
   */
  async indexDocument(indexName, documentId, document, options = {}) {
    await this.initialize();

    const index = this.indexes.get(indexName);
    if (!index) {
      throw new Error(`Index ${indexName} not found`);
    }

    const {
      fields = index.fields,
      boost = 1.0 // Field boost factor
    } = options;

    // Tokenize document
    const tokens = this.tokenizeDocument(document, fields, index.analyzer);

    // Create posting list
    const postings = new Map(); // term -> [documentId, positions, field]

    for (const [field, fieldTokens] of Object.entries(tokens)) {
      for (let i = 0; i < fieldTokens.length; i++) {
        const term = fieldTokens[i].toLowerCase();
        if (!postings.has(term)) {
          postings.set(term, {
            term,
            documents: new Map(),
            documentFrequency: 0
          });
        }

        const posting = postings.get(term);
        if (!posting.documents.has(documentId)) {
          posting.documents.set(documentId, {
            documentId,
            positions: [],
            fields: new Set(),
            termFrequency: 0
          });
          posting.documentFrequency++;
        }

        const docPosting = posting.documents.get(documentId);
        docPosting.positions.push(i);
        docPosting.fields.add(field);
        docPosting.termFrequency++;
      }
    }

    // Store postings in segment
    const segmentId = await this.createSegment(indexName, postings, documentId);

    // Update index statistics
    index.documentCount++;
    index.termCount += postings.size;
    if (!index.segments.includes(segmentId)) {
      index.segments.push(segmentId);
    }

    await this.saveIndex(indexName, index);

    this.emit('document-indexed', { indexName, documentId });

    return { documentId, segmentId, termCount: postings.size };
  }

  /**
   * Search index
   */
  async search(indexName, query, options = {}) {
    await this.initialize();

    const index = this.indexes.get(indexName);
    if (!index) {
      throw new Error(`Index ${indexName} not found`);
    }

    const {
      fields = index.fields,
      limit = 10,
      offset = 0,
      minScore = 0.0
    } = options;

    // Tokenize query
    const queryTerms = this.tokenizeQuery(query, index.analyzer);

    // Search across all segments
    const documentScores = new Map(); // documentId -> score

    for (const segmentId of index.segments) {
      const segment = await this.loadSegment(segmentId);
      if (!segment) continue;

      for (const term of queryTerms) {
        const posting = segment.postings.get(term.toLowerCase());
        if (!posting) continue;

        // Calculate TF-IDF score
        const idf = Math.log(index.documentCount / (posting.documentFrequency || 1));
        
        for (const [docId, docPosting] of posting.documents.entries()) {
          const tf = docPosting.termFrequency;
          const tfidf = tf * idf;
          
          // Boost score if term appears in multiple fields
          const fieldBoost = docPosting.fields.size > 1 ? 1.2 : 1.0;
          const score = tfidf * fieldBoost;

          if (!documentScores.has(docId)) {
            documentScores.set(docId, {
              documentId: docId,
              score: 0,
              matches: []
            });
          }

          const docResult = documentScores.get(docId);
          docResult.score += score;
          docResult.matches.push({
            term,
            positions: docPosting.positions,
            fields: Array.from(docPosting.fields),
            tf,
            idf
          });
        }
      }
    }

    // Sort by score and apply limits
    const results = Array.from(documentScores.values())
      .filter(result => result.score >= minScore)
      .sort((a, b) => b.score - a.score)
      .slice(offset, offset + limit);

    // Calculate relevance scores (normalize to 0-1)
    const maxScore = results.length > 0 ? results[0].score : 1;
    for (const result of results) {
      result.relevance = maxScore > 0 ? result.score / maxScore : 0;
    }

    this.emit('search-executed', { indexName, query, resultCount: results.length });

    return {
      query,
      results,
      total: documentScores.size,
      took: Date.now() // Simplified timing
    };
  }

  /**
   * Tokenize document
   */
  tokenizeDocument(document, fields, analyzer) {
    const tokens = {};

    const fieldsToIndex = fields.includes('*') ? Object.keys(document) : fields;

    for (const field of fieldsToIndex) {
      const value = document[field];
      if (!value) continue;

      const text = typeof value === 'string' ? value : JSON.stringify(value);
      tokens[field] = this.tokenize(text, analyzer);
    }

    return tokens;
  }

  /**
   * Tokenize query
   */
  tokenizeQuery(query, analyzer) {
    return this.tokenize(query, analyzer);
  }

  /**
   * Tokenize text
   */
  tokenize(text, analyzer) {
    if (!text || typeof text !== 'string') {
      return [];
    }

    switch (analyzer) {
      case 'keyword':
        return [text];
      
      case 'whitespace':
        return text.split(/\s+/).filter(t => t.length > 0);
      
      case 'standard':
      default:
        // Standard analyzer: lowercase, remove punctuation, split on whitespace
        return text
          .toLowerCase()
          .replace(/[^\w\s]/g, ' ')
          .split(/\s+/)
          .filter(t => t.length > 0);
    }
  }

  /**
   * Create index segment
   */
  async createSegment(indexName, postings, documentId) {
    const segmentId = `segment-${indexName}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    
    const segment = {
      id: segmentId,
      indexName,
      documentId,
      postings: this.serializePostings(postings),
      createdAt: new Date().toISOString()
    };

    // Encrypt segment if index is encrypted
    const index = this.indexes.get(indexName);
    if (index && index.encrypted) {
      segment.encrypted = true;
      segment.data = this.encryption.encryptToString(JSON.stringify(segment.postings));
      delete segment.postings; // Remove unencrypted data
    }

    this.segments.set(segmentId, segment);
    await this.saveSegment(segmentId, segment);

    return segmentId;
  }

  /**
   * Load segment
   */
  async loadSegment(segmentId) {
    // Check cache first
    if (this.segments.has(segmentId)) {
      const segment = this.segments.get(segmentId);
      return this.deserializeSegment(segment);
    }

    // Load from storage
    const segment = await this.storageManager.get(`search:segment:${segmentId}`);
    if (!segment) {
      return null;
    }

    this.segments.set(segmentId, segment);
    return this.deserializeSegment(segment);
  }

  /**
   * Deserialize segment (decrypt if needed)
   */
  deserializeSegment(segment) {
    if (segment.encrypted && segment.data) {
      // Decrypt
      const decrypted = this.encryption.decrypt(segment.data);
      segment.postings = JSON.parse(decrypted);
    }

    // Deserialize postings
    return {
      id: segment.id,
      indexName: segment.indexName,
      documentId: segment.documentId,
      postings: this.deserializePostings(segment.postings)
    };
  }

  /**
   * Serialize postings for storage
   */
  serializePostings(postings) {
    const serialized = {};
    
    for (const [term, posting] of postings.entries()) {
      serialized[term] = {
        term: posting.term,
        documentFrequency: posting.documentFrequency,
        documents: {}
      };

      for (const [docId, docPosting] of posting.documents.entries()) {
        serialized[term].documents[docId] = {
          documentId: docPosting.documentId,
          positions: docPosting.positions,
          fields: Array.from(docPosting.fields),
          termFrequency: docPosting.termFrequency
        };
      }
    }

    return serialized;
  }

  /**
   * Deserialize postings from storage
   */
  deserializePostings(serialized) {
    const postings = new Map();

    for (const [term, posting] of Object.entries(serialized)) {
      const postingMap = {
        term: posting.term,
        documents: new Map(),
        documentFrequency: posting.documentFrequency
      };

      for (const [docId, docPosting] of Object.entries(posting.documents)) {
        postingMap.documents.set(docId, {
          documentId: docPosting.documentId,
          positions: docPosting.positions,
          fields: new Set(docPosting.fields),
          termFrequency: docPosting.termFrequency
        });
      }

      postings.set(term, postingMap);
    }

    return postings;
  }

  /**
   * Delete document from index
   */
  async deleteDocument(indexName, documentId) {
    await this.initialize();

    const index = this.indexes.get(indexName);
    if (!index) {
      throw new Error(`Index ${indexName} not found`);
    }

    // Remove from all segments
    for (const segmentId of index.segments) {
      const segment = await this.loadSegment(segmentId);
      if (segment && segment.documentId === documentId) {
        // Delete segment
        await this.storageManager.delete(`search:segment:${segmentId}`);
        this.segments.delete(segmentId);
        index.segments = index.segments.filter(id => id !== segmentId);
      } else if (segment) {
        // Remove document from segment postings
        for (const posting of segment.postings.values()) {
          if (posting.documents.has(documentId)) {
            posting.documents.delete(documentId);
            posting.documentFrequency--;
          }
        }
        await this.saveSegment(segmentId, segment);
      }
    }

    index.documentCount = Math.max(0, index.documentCount - 1);
    await this.saveIndex(indexName, index);

    this.emit('document-deleted', { indexName, documentId });

    return { success: true };
  }

  /**
   * Get index statistics
   */
  async getIndexStats(indexName) {
    await this.initialize();

    const index = this.indexes.get(indexName);
    if (!index) {
      throw new Error(`Index ${indexName} not found`);
    }

    return {
      name: index.name,
      documentCount: index.documentCount,
      termCount: index.termCount,
      segmentCount: index.segments.length,
      createdAt: index.createdAt
    };
  }

  /**
   * List all indexes
   */
  async listIndexes() {
    await this.initialize();

    return Array.from(this.indexes.values()).map(index => ({
      name: index.name,
      documentCount: index.documentCount,
      termCount: index.termCount,
      createdAt: index.createdAt
    }));
  }

  /**
   * Save index to storage
   */
  async saveIndex(indexName, index) {
    const indexData = {
      ...index,
      segments: index.segments // Store segment IDs
    };
    await this.storageManager.put(`search:index:${indexName}`, indexData);
  }

  /**
   * Save segment to storage
   */
  async saveSegment(segmentId, segment) {
    await this.storageManager.put(`search:segment:${segmentId}`, segment);
  }

  /**
   * Load indexes from storage
   */
  async loadIndexes() {
    try {
      // In production, would scan for search:index:* keys
      // For now, indexes are loaded on-demand
    } catch (err) {
      console.warn('Failed to load indexes:', err.message);
    }
  }
}

// Singleton instance
let invertedIndexInstance = null;

export function getInvertedIndex() {
  if (!invertedIndexInstance) {
    invertedIndexInstance = new InvertedIndex();
  }
  return invertedIndexInstance;
}

