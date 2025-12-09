/**
 * Tests for Local Analytics Engine
 */

import { describe, it, before, after } from 'mocha';
import { expect } from 'chai';
import { getColumnarStorage } from '../src/analytics/ColumnarStorage.js';
import { getQueryEngine } from '../src/analytics/QueryEngine.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';

describe('Local Analytics Engine', () => {
  let storage;
  let queryEngine;
  let storageManager;

  before(async () => {
    storage = getColumnarStorage();
    await storage.initialize();

    queryEngine = getQueryEngine();
    await queryEngine.initialize();

    storageManager = getStorageManager();
    await storageManager.initialize();
  });

  describe('Table Creation', () => {
    it('should create a new table', async () => {
      const table = await storage.createTable('test-table', {
        columns: [
          { name: 'id', type: 'number' },
          { name: 'name', type: 'string' },
          { name: 'email', type: 'string' }
        ]
      });

      expect(table).to.have.property('name', 'test-table');
      expect(table).to.have.property('rowCount', 0);
      expect(table.schema).to.have.length(3);
    });

    it('should throw error if table already exists', async () => {
      await storage.createTable('duplicate-table', {
        columns: [{ name: 'id', type: 'number' }]
      });

      try {
        await storage.createTable('duplicate-table', {
          columns: [{ name: 'id', type: 'number' }]
        });
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('already exists');
      }
    });
  });

  describe('Data Insertion', () => {
    before(async () => {
      await storage.createTable('insert-test', {
        columns: [
          { name: 'id', type: 'number' },
          { name: 'name', type: 'string' },
          { name: 'value', type: 'number' }
        ]
      });
    });

    it('should insert a single row', async () => {
      const result = await storage.insert('insert-test', {
        id: 1,
        name: 'Test',
        value: 100
      });

      expect(result).to.have.property('inserted', 1);
    });

    it('should insert multiple rows', async () => {
      const result = await storage.insert('insert-test', [
        { id: 2, name: 'Test2', value: 200 },
        { id: 3, name: 'Test3', value: 300 }
      ]);

      expect(result).to.have.property('inserted', 2);
    });

    it('should handle null values', async () => {
      const result = await storage.insert('insert-test', {
        id: 4,
        name: null,
        value: 400
      });

      expect(result).to.have.property('inserted', 1);

      const queryResult = await storage.query('insert-test', {
        where: { id: 4 }
      });

      expect(queryResult.rows[0].name).to.be.null;
    });
  });

  describe('Query Functionality', () => {
    before(async () => {
      await storage.createTable('query-test', {
        columns: [
          { name: 'id', type: 'number' },
          { name: 'name', type: 'string' },
          { name: 'category', type: 'string' },
          { name: 'price', type: 'number' }
        ]
      });

      await storage.insert('query-test', [
        { id: 1, name: 'Product A', category: 'Electronics', price: 100 },
        { id: 2, name: 'Product B', category: 'Electronics', price: 200 },
        { id: 3, name: 'Product C', category: 'Books', price: 50 },
        { id: 4, name: 'Product D', category: 'Books', price: 75 }
      ]);
    });

    it('should query all columns', async () => {
      const result = await storage.query('query-test', {
        columns: '*'
      });

      expect(result).to.have.property('rows');
      expect(result.rows.length).to.equal(4);
      expect(result.rows[0]).to.have.property('id');
      expect(result.rows[0]).to.have.property('name');
      expect(result.rows[0]).to.have.property('category');
      expect(result.rows[0]).to.have.property('price');
    });

    it('should query specific columns', async () => {
      const result = await storage.query('query-test', {
        columns: ['id', 'name']
      });

      expect(result.rows.length).to.equal(4);
      expect(result.rows[0]).to.have.property('id');
      expect(result.rows[0]).to.have.property('name');
      expect(result.rows[0]).to.not.have.property('category');
    });

    it('should filter with WHERE clause', async () => {
      const result = await storage.query('query-test', {
        where: { category: 'Electronics' }
      });

      expect(result.rows.length).to.equal(2);
      expect(result.rows.every(r => r.category === 'Electronics')).to.be.true;
    });

    it('should filter with WHERE clause operators', async () => {
      const result = await storage.query('query-test', {
        where: { price: { op: '>', value: 75 } }
      });

      expect(result.rows.length).to.equal(2);
      expect(result.rows.every(r => r.price > 75)).to.be.true;
    });

    it('should sort with ORDER BY', async () => {
      const result = await storage.query('query-test', {
        orderBy: [{ column: 'price', direction: 'ASC' }]
      });

      expect(result.rows.length).to.equal(4);
      for (let i = 1; i < result.rows.length; i++) {
        expect(result.rows[i].price).to.be.at.least(result.rows[i - 1].price);
      }
    });

    it('should apply LIMIT', async () => {
      const result = await storage.query('query-test', {
        limit: 2
      });

      expect(result.rows.length).to.equal(2);
    });

    it('should apply OFFSET', async () => {
      const result = await storage.query('query-test', {
        limit: 2,
        offset: 2
      });

      expect(result.rows.length).to.equal(2);
      expect(result.rows[0].id).to.equal(3);
    });
  });

  describe('Aggregation', () => {
    before(async () => {
      await storage.createTable('agg-test', {
        columns: [
          { name: 'category', type: 'string' },
          { name: 'amount', type: 'number' }
        ]
      });

      await storage.insert('agg-test', [
        { category: 'A', amount: 100 },
        { category: 'A', amount: 200 },
        { category: 'B', amount: 150 },
        { category: 'B', amount: 250 }
      ]);
    });

    it('should group by column', async () => {
      const result = await storage.aggregate('agg-test', {
        groupBy: ['category'],
        aggregations: [
          { function: 'COUNT', column: 'amount', alias: 'count' },
          { function: 'SUM', column: 'amount', alias: 'total' }
        ]
      });

      expect(result.rows.length).to.equal(2);
      expect(result.rows.find(r => r.category === 'A').total).to.equal(300);
      expect(result.rows.find(r => r.category === 'B').total).to.equal(400);
    });

    it('should calculate AVG', async () => {
      const result = await storage.aggregate('agg-test', {
        groupBy: ['category'],
        aggregations: [
          { function: 'AVG', column: 'amount', alias: 'average' }
        ]
      });

      expect(result.rows.length).to.equal(2);
      expect(result.rows.find(r => r.category === 'A').average).to.equal(150);
    });

    it('should calculate MIN and MAX', async () => {
      const result = await storage.aggregate('agg-test', {
        groupBy: ['category'],
        aggregations: [
          { function: 'MIN', column: 'amount', alias: 'min' },
          { function: 'MAX', column: 'amount', alias: 'max' }
        ]
      });

      expect(result.rows.length).to.equal(2);
      const categoryA = result.rows.find(r => r.category === 'A');
      expect(categoryA.min).to.equal(100);
      expect(categoryA.max).to.equal(200);
    });
  });

  describe('SQL-like Query Parser', () => {
    it('should parse SELECT query', async () => {
      await storage.createTable('parser-test', {
        columns: [
          { name: 'id', type: 'number' },
          { name: 'name', type: 'string' }
        ]
      });

      await storage.insert('parser-test', [
        { id: 1, name: 'Test' }
      ]);

      const result = await queryEngine.execute('SELECT * FROM parser-test');

      expect(result).to.have.property('rows');
      expect(result.rows.length).to.equal(1);
    });

    it('should parse SELECT with WHERE', async () => {
      const result = await queryEngine.execute("SELECT * FROM parser-test WHERE id = 1");

      expect(result.rows.length).to.equal(1);
      expect(result.rows[0].id).to.equal(1);
    });

    it('should parse SELECT with ORDER BY', async () => {
      await storage.insert('parser-test', [
        { id: 2, name: 'Test2' }
      ]);

      const result = await queryEngine.execute('SELECT * FROM parser-test ORDER BY id DESC');

      expect(result.rows.length).to.equal(2);
      expect(result.rows[0].id).to.equal(2);
    });

    it('should parse INSERT query', async () => {
      await storage.createTable('insert-query-test', {
        columns: [
          { name: 'id', type: 'number' },
          { name: 'name', type: 'string' }
        ]
      });

      const result = await queryEngine.execute("INSERT INTO insert-query-test (id, name) VALUES (1, 'Test')");

      expect(result).to.have.property('inserted', 1);
    });

    it('should parse CREATE TABLE query', async () => {
      const result = await queryEngine.execute('CREATE TABLE sql-test (id number, name string)');

      expect(result).to.have.property('name', 'sql-test');
      expect(result.schema.columns).to.have.length(2);
    });
  });

  describe('Performance', () => {
    it('should handle large datasets efficiently', async function() {
      this.timeout(10000);

      await storage.createTable('perf-test', {
        columns: [
          { name: 'id', type: 'number' },
          { name: 'value', type: 'number' }
        ]
      });

      // Insert 1000 rows
      const rows = [];
      for (let i = 0; i < 1000; i++) {
        rows.push({ id: i, value: Math.random() * 1000 });
      }

      const start = Date.now();
      await storage.insert('perf-test', rows);
      const insertTime = Date.now() - start;

      expect(insertTime).to.be.lessThan(5000); // Should complete in < 5 seconds

      // Query performance
      const queryStart = Date.now();
      const result = await storage.query('perf-test', {
        where: { value: { op: '>', value: 500 } }
      });
      const queryTime = Date.now() - queryStart;

      expect(queryTime).to.be.lessThan(2000); // Should complete in < 2 seconds
      expect(result.rows.length).to.be.greaterThan(0);
    });
  });

  describe('Memory Limits', () => {
    it('should handle memory efficiently with columnar storage', async function() {
      this.timeout(10000);

      await storage.createTable('memory-test', {
        columns: [
          { name: 'id', type: 'number' },
          { name: 'data', type: 'string' }
        ]
      });

      // Insert rows with large strings
      const rows = [];
      for (let i = 0; i < 100; i++) {
        rows.push({
          id: i,
          data: 'x'.repeat(1000) // 1KB per row
        });
      }

      await storage.insert('memory-test', rows);

      // Query should not load all data into memory at once
      const result = await storage.query('memory-test', {
        columns: ['id'], // Only select id column
        limit: 10
      });

      expect(result.rows.length).to.equal(10);
      // Columnar storage should only load id column, not data column
    });
  });

  describe('Table Statistics', () => {
    it('should return table statistics', async () => {
      await storage.createTable('stats-test', {
        columns: [
          { name: 'id', type: 'number' },
          { name: 'name', type: 'string' }
        ]
      });

      await storage.insert('stats-test', [
        { id: 1, name: 'Test' },
        { id: 2, name: null }
      ]);

      const stats = await storage.getTableStats('stats-test');

      expect(stats).to.have.property('rowCount', 2);
      expect(stats).to.have.property('columnCount', 2);
      expect(stats.columns.id.nullCount).to.equal(0);
      expect(stats.columns.name.nullCount).to.equal(1);
    });
  });

  describe('List Tables', () => {
    it('should list all tables', async () => {
      await storage.createTable('list-test-1', {
        columns: [{ name: 'id', type: 'number' }]
      });
      await storage.createTable('list-test-2', {
        columns: [{ name: 'id', type: 'number' }]
      });

      const tables = await storage.listTables();

      expect(tables).to.be.an('array');
      expect(tables.length).to.be.greaterThan(0);
      
      const names = tables.map(t => t.name);
      expect(names).to.include('list-test-1');
      expect(names).to.include('list-test-2');
    });
  });
});

