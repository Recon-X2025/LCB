/**
 * Tests for LCSearch Engine
 */

import { describe, it, before, after } from 'mocha';
import { expect } from 'chai';
import { getInvertedIndex } from '../src/search/InvertedIndex.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';

describe('LCSearch Engine', () => {
  let indexEngine;
  let storageManager;

  before(async () => {
    indexEngine = getInvertedIndex();
    await indexEngine.initialize();

    storageManager = getStorageManager();
    await storageManager.initialize();
  });

  describe('Index Creation', () => {
    it('should create a new index', async () => {
      const index = await indexEngine.createIndex('test-index', {
        fields: ['*'],
        analyzer: 'standard',
        encrypted: true
      });

      expect(index).to.have.property('name', 'test-index');
      expect(index).to.have.property('analyzer', 'standard');
      expect(index).to.have.property('encrypted', true);
      expect(index).to.have.property('documentCount', 0);
    });

    it('should throw error if index already exists', async () => {
      await indexEngine.createIndex('duplicate-index');

      try {
        await indexEngine.createIndex('duplicate-index');
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('already exists');
      }
    });
  });

  describe('Document Indexing', () => {
    it('should index a document', async () => {
      await indexEngine.createIndex('indexing-test');

      const result = await indexEngine.indexDocument('indexing-test', 'doc-1', {
        title: 'Test Document',
        content: 'This is a test document with some content'
      });

      expect(result).to.have.property('documentId', 'doc-1');
      expect(result).to.have.property('segmentId');
      expect(result).to.have.property('termCount');
      expect(result.termCount).to.be.greaterThan(0);
    });

    it('should index multiple documents', async () => {
      await indexEngine.createIndex('multi-doc-test');

      await indexEngine.indexDocument('multi-doc-test', 'doc-1', {
        title: 'First Document',
        content: 'Content of first document'
      });

      await indexEngine.indexDocument('multi-doc-test', 'doc-2', {
        title: 'Second Document',
        content: 'Content of second document'
      });

      const stats = await indexEngine.getIndexStats('multi-doc-test');
      expect(stats.documentCount).to.equal(2);
    });

    it('should index specific fields only', async () => {
      await indexEngine.createIndex('field-test', {
        fields: ['title']
      });

      await indexEngine.indexDocument('field-test', 'doc-1', {
        title: 'Test Title',
        content: 'This should not be indexed',
        metadata: 'This should also not be indexed'
      });

      // Search for content term - should not find
      const results = await indexEngine.search('field-test', 'should');
      expect(results.results.length).to.equal(0);

      // Search for title term - should find
      const titleResults = await indexEngine.search('field-test', 'title');
      expect(titleResults.results.length).to.be.greaterThan(0);
    });
  });

  describe('Search Functionality', () => {
    before(async () => {
      // Create test index with documents
      await indexEngine.createIndex('search-test');

      await indexEngine.indexDocument('search-test', 'doc-1', {
        title: 'JavaScript Tutorial',
        content: 'Learn JavaScript programming language'
      });

      await indexEngine.indexDocument('search-test', 'doc-2', {
        title: 'Python Guide',
        content: 'Python is a popular programming language'
      });

      await indexEngine.indexDocument('search-test', 'doc-3', {
        title: 'Web Development',
        content: 'Build web applications with JavaScript and HTML'
      });
    });

    it('should find documents by query', async () => {
      const results = await indexEngine.search('search-test', 'JavaScript');

      expect(results).to.have.property('query', 'JavaScript');
      expect(results).to.have.property('results');
      expect(results.results.length).to.be.greaterThan(0);
    });

    it('should return relevance scores', async () => {
      const results = await indexEngine.search('search-test', 'JavaScript');

      expect(results.results.length).to.be.greaterThan(0);
      
      for (const result of results.results) {
        expect(result).to.have.property('score');
        expect(result).to.have.property('relevance');
        expect(result.relevance).to.be.at.least(0);
        expect(result.relevance).to.be.at.most(1);
      }
    });

    it('should rank results by relevance', async () => {
      const results = await indexEngine.search('search-test', 'programming language');

      expect(results.results.length).to.be.greaterThan(0);
      
      // Results should be sorted by score (descending)
      for (let i = 1; i < results.results.length; i++) {
        expect(results.results[i - 1].score).to.be.at.least(results.results[i].score);
      }
    });

    it('should respect limit and offset', async () => {
      const results1 = await indexEngine.search('search-test', 'language', { limit: 2, offset: 0 });
      const results2 = await indexEngine.search('search-test', 'language', { limit: 2, offset: 2 });

      expect(results1.results.length).to.be.at.most(2);
      expect(results2.results.length).to.be.at.most(2);
      
      // Results should be different
      if (results1.results.length > 0 && results2.results.length > 0) {
        const ids1 = results1.results.map(r => r.documentId);
        const ids2 = results2.results.map(r => r.documentId);
        expect(ids1).to.not.deep.equal(ids2);
      }
    });

    it('should filter by minimum score', async () => {
      const results = await indexEngine.search('search-test', 'language', {
        minScore: 10.0 // High threshold
      });

      // All results should have score >= minScore
      for (const result of results.results) {
        expect(result.score).to.be.at.least(10.0);
      }
    });

    it('should return match information', async () => {
      const results = await indexEngine.search('search-test', 'JavaScript');

      expect(results.results.length).to.be.greaterThan(0);
      
      const firstResult = results.results[0];
      expect(firstResult).to.have.property('matches');
      expect(firstResult.matches.length).to.be.greaterThan(0);
      
      for (const match of firstResult.matches) {
        expect(match).to.have.property('term');
        expect(match).to.have.property('tf');
        expect(match).to.have.property('idf');
        expect(match).to.have.property('fields');
      }
    });
  });

  describe('Tokenization', () => {
    it('should tokenize with standard analyzer', async () => {
      const tokens = indexEngine.tokenize('Hello, World! This is a test.', 'standard');
      
      expect(tokens).to.be.an('array');
      expect(tokens).to.include('hello');
      expect(tokens).to.include('world');
      expect(tokens).to.include('this');
      expect(tokens).to.include('is');
      expect(tokens).to.include('test');
    });

    it('should tokenize with whitespace analyzer', async () => {
      const tokens = indexEngine.tokenize('Hello World Test', 'whitespace');
      
      expect(tokens).to.be.an('array');
      expect(tokens).to.include('Hello');
      expect(tokens).to.include('World');
      expect(tokens).to.include('Test');
    });

    it('should tokenize with keyword analyzer', async () => {
      const tokens = indexEngine.tokenize('Hello World', 'keyword');
      
      expect(tokens).to.be.an('array');
      expect(tokens.length).to.equal(1);
      expect(tokens[0]).to.equal('Hello World');
    });
  });

  describe('Encrypted Storage', () => {
    it('should encrypt index segments when enabled', async () => {
      await indexEngine.createIndex('encrypted-test', {
        encrypted: true
      });

      await indexEngine.indexDocument('encrypted-test', 'doc-1', {
        title: 'Encrypted Document',
        content: 'This content should be encrypted'
      });

      // Get segment
      const index = indexEngine.indexes.get('encrypted-test');
      expect(index.segments.length).to.be.greaterThan(0);

      const segmentId = index.segments[0];
      const segment = await indexEngine.loadSegment(segmentId);
      
      // Segment should be decrypted when loaded
      expect(segment).to.have.property('postings');
      expect(segment.postings).to.be.instanceOf(Map);
    });

    it('should store encrypted data in storage', async () => {
      await indexEngine.createIndex('encrypted-storage-test', {
        encrypted: true
      });

      await indexEngine.indexDocument('encrypted-storage-test', 'doc-1', {
        title: 'Test',
        content: 'Content'
      });

      const index = indexEngine.indexes.get('encrypted-storage-test');
      const segmentId = index.segments[0];
      
      // Check raw storage - should be encrypted
      const rawSegment = await storageManager.get(`search:segment:${segmentId}`);
      expect(rawSegment).to.have.property('encrypted', true);
      expect(rawSegment).to.have.property('data');
      expect(rawSegment.data).to.be.a('string');
    });
  });

  describe('Relevance Scoring', () => {
    before(async () => {
      await indexEngine.createIndex('relevance-test');

      // Index documents with varying term frequencies
      await indexEngine.indexDocument('relevance-test', 'doc-high', {
        title: 'JavaScript JavaScript JavaScript',
        content: 'JavaScript is a programming language'
      });

      await indexEngine.indexDocument('relevance-test', 'doc-low', {
        title: 'Python',
        content: 'Python is also a programming language'
      });
    });

    it('should score documents with higher term frequency higher', async () => {
      const results = await indexEngine.search('relevance-test', 'JavaScript');

      expect(results.results.length).to.be.greaterThan(0);
      
      // Document with more occurrences should rank higher
      const highFreqDoc = results.results.find(r => r.documentId === 'doc-high');
      const lowFreqDoc = results.results.find(r => r.documentId === 'doc-low');
      
      if (highFreqDoc && lowFreqDoc) {
        expect(highFreqDoc.score).to.be.greaterThan(lowFreqDoc.score);
      }
    });

    it('should calculate TF-IDF scores', async () => {
      const results = await indexEngine.search('relevance-test', 'programming');

      expect(results.results.length).to.be.greaterThan(0);
      
      for (const result of results.results) {
        for (const match of result.matches) {
          expect(match).to.have.property('tf');
          expect(match).to.have.property('idf');
          expect(match.tf).to.be.greaterThan(0);
          expect(match.idf).to.be.greaterThan(0);
        }
      }
    });
  });

  describe('Document Deletion', () => {
    it('should delete document from index', async () => {
      await indexEngine.createIndex('delete-test');

      await indexEngine.indexDocument('delete-test', 'doc-to-delete', {
        title: 'Document to Delete',
        content: 'This will be deleted'
      });

      const statsBefore = await indexEngine.getIndexStats('delete-test');
      expect(statsBefore.documentCount).to.equal(1);

      await indexEngine.deleteDocument('delete-test', 'doc-to-delete');

      const statsAfter = await indexEngine.getIndexStats('delete-test');
      expect(statsAfter.documentCount).to.equal(0);
    });

    it('should not find deleted document in search', async () => {
      await indexEngine.createIndex('delete-search-test');

      await indexEngine.indexDocument('delete-search-test', 'doc-1', {
        title: 'Document One',
        content: 'First document'
      });

      await indexEngine.indexDocument('delete-search-test', 'doc-2', {
        title: 'Document Two',
        content: 'Second document'
      });

      // Search should find both
      let results = await indexEngine.search('delete-search-test', 'document');
      expect(results.results.length).to.equal(2);

      // Delete one
      await indexEngine.deleteDocument('delete-search-test', 'doc-1');

      // Search should find only one
      results = await indexEngine.search('delete-search-test', 'document');
      expect(results.results.length).to.equal(1);
      expect(results.results[0].documentId).to.equal('doc-2');
    });
  });

  describe('Index Statistics', () => {
    it('should return index statistics', async () => {
      await indexEngine.createIndex('stats-test');

      await indexEngine.indexDocument('stats-test', 'doc-1', {
        title: 'Test',
        content: 'Content'
      });

      const stats = await indexEngine.getIndexStats('stats-test');

      expect(stats).to.have.property('name', 'stats-test');
      expect(stats).to.have.property('documentCount', 1);
      expect(stats).to.have.property('termCount');
      expect(stats).to.have.property('segmentCount', 1);
    });
  });

  describe('List Indexes', () => {
    it('should list all indexes', async () => {
      await indexEngine.createIndex('list-test-1');
      await indexEngine.createIndex('list-test-2');

      const indexes = await indexEngine.listIndexes();

      expect(indexes).to.be.an('array');
      expect(indexes.length).to.be.greaterThan(0);
      
      const names = indexes.map(idx => idx.name);
      expect(names).to.include('list-test-1');
      expect(names).to.include('list-test-2');
    });
  });
});

