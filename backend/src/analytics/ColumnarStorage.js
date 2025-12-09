/**
 * Columnar Storage Engine for Analytics
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { mkdir, writeFile, readFile } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

export class ColumnarStorage extends EventEmitter {
  constructor(config = {}) {
    super();
    this.storageManager = null;
    this.basePath = config.basePath || './data/analytics';
    this.tables = new Map(); // tableName -> table metadata
    this.columns = new Map(); // tableName -> { columnName -> column data }
    this.initialized = false;
  }

  /**
   * Initialize columnar storage
   */
  async initialize() {
    if (this.initialized) return;

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    // Ensure analytics directory exists
    await mkdir(this.basePath, { recursive: true });
    await mkdir(join(this.basePath, 'tables'), { recursive: true });

    // Load existing tables
    await this.loadTables();

    this.initialized = true;
    console.log('✓ Columnar storage initialized');
  }

  /**
   * Create a new table
   */
  async createTable(tableName, schema) {
    await this.initialize();

    if (this.tables.has(tableName)) {
      throw new Error(`Table ${tableName} already exists`);
    }

    const table = {
      name: tableName,
      schema: schema.columns || [],
      rowCount: 0,
      createdAt: new Date().toISOString(),
      columns: {}
    };

    // Initialize column storage
    for (const col of schema.columns) {
      table.columns[col.name] = {
        name: col.name,
        type: col.type || 'string',
        data: [],
        nullCount: 0
      };
    }

    this.tables.set(tableName, table);
    this.columns.set(tableName, table.columns);
    await this.saveTable(tableName, table);

    this.emit('table-created', { tableName });

    return table;
  }

  /**
   * Insert rows into table
   */
  async insert(tableName, rows) {
    await this.initialize();

    const table = this.tables.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} not found`);
    }

    if (!Array.isArray(rows)) {
      rows = [rows];
    }

    // Validate schema
    for (const row of rows) {
      for (const col of table.schema) {
        if (!(col.name in row) && !col.nullable) {
          throw new Error(`Column ${col.name} is required`);
        }
      }
    }

    // Insert into columnar format
    for (const row of rows) {
      for (const colName in table.columns) {
        const column = table.columns[colName];
        const value = row[colName] !== undefined ? row[colName] : null;
        
        column.data.push(value);
        if (value === null) {
          column.nullCount++;
        }
      }
      table.rowCount++;
    }

    await this.saveTable(tableName, table);
    await this.saveColumns(tableName, table.columns);

    this.emit('rows-inserted', { tableName, count: rows.length });

    return { inserted: rows.length };
  }

  /**
   * Query table (columnar scan)
   */
  async query(tableName, options = {}) {
    await this.initialize();

    const table = this.tables.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} not found`);
    }

    const {
      columns = '*',
      where = null,
      orderBy = null,
      limit = null,
      offset = 0
    } = options;

    // Load columns if not in memory
    if (!this.columns.has(tableName)) {
      await this.loadColumns(tableName);
    }

    const columnData = this.columns.get(tableName);
    const rowCount = table.rowCount;

    // Select columns
    const selectedColumns = columns === '*' 
      ? Object.keys(columnData)
      : Array.isArray(columns) ? columns : [columns];

    // Build result set (columnar to row conversion)
    const results = [];
    
    for (let i = offset; i < rowCount; i++) {
      if (limit !== null && results.length >= limit) {
        break;
      }

      const row = {};
      let includeRow = true;

      // Build row from columns
      for (const colName of selectedColumns) {
        if (!columnData[colName]) {
          continue;
        }
        row[colName] = columnData[colName].data[i];
      }

      // Apply WHERE clause
      if (where && !this.evaluateWhere(row, where)) {
        includeRow = false;
      }

      if (includeRow) {
        results.push(row);
      }
    }

    // Apply ORDER BY
    if (orderBy) {
      results.sort((a, b) => {
        for (const { column, direction } of orderBy) {
          const aVal = a[column];
          const bVal = b[column];
          const cmp = this.compareValues(aVal, bVal);
          if (cmp !== 0) {
            return direction === 'DESC' ? -cmp : cmp;
          }
        }
        return 0;
      });
    }

    return {
      columns: selectedColumns,
      rows: results,
      count: results.length,
      total: rowCount
    };
  }

  /**
   * Evaluate WHERE clause
   */
  evaluateWhere(row, where) {
    if (typeof where === 'function') {
      return where(row);
    }

    if (typeof where === 'object') {
      // Simple object-based where: { column: value } or { column: { op: value } }
      for (const [column, condition] of Object.entries(where)) {
        const rowValue = row[column];
        
        if (typeof condition === 'object' && condition.op) {
          // Operator-based condition
          const { op, value } = condition;
          switch (op) {
            case '=':
              if (rowValue !== value) return false;
              break;
            case '!=':
            case '<>':
              if (rowValue === value) return false;
              break;
            case '>':
              if (rowValue <= value) return false;
              break;
            case '>=':
              if (rowValue < value) return false;
              break;
            case '<':
              if (rowValue >= value) return false;
              break;
            case '<=':
              if (rowValue > value) return false;
              break;
            case 'IN':
              if (!Array.isArray(value) || !value.includes(rowValue)) return false;
              break;
            case 'NOT IN':
              if (Array.isArray(value) && value.includes(rowValue)) return false;
              break;
            case 'LIKE':
              const pattern = value.replace(/%/g, '.*').replace(/_/g, '.');
              const regex = new RegExp(`^${pattern}$`, 'i');
              if (!regex.test(String(rowValue))) return false;
              break;
            default:
              return false;
          }
        } else {
          // Direct value comparison
          if (rowValue !== condition) return false;
        }
      }
      return true;
    }

    return true;
  }

  /**
   * Compare values for sorting
   */
  compareValues(a, b) {
    if (a === null && b === null) return 0;
    if (a === null) return 1;
    if (b === null) return -1;
    
    if (typeof a === 'number' && typeof b === 'number') {
      return a - b;
    }
    
    return String(a).localeCompare(String(b));
  }

  /**
   * Aggregate query (GROUP BY)
   */
  async aggregate(tableName, options = {}) {
    await this.initialize();

    const table = this.tables.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} not found`);
    }

    const {
      groupBy = [],
      aggregations = [],
      where = null
    } = options;

    // Load columns
    if (!this.columns.has(tableName)) {
      await this.loadColumns(tableName);
    }

    const columnData = this.columns.get(tableName);
    const rowCount = table.rowCount;

    // Build groups
    const groups = new Map(); // groupKey -> { values: [], rows: [] }

    for (let i = 0; i < rowCount; i++) {
      const row = {};
      for (const colName in columnData) {
        row[colName] = columnData[colName].data[i];
      }

      // Apply WHERE clause
      if (where && !this.evaluateWhere(row, where)) {
        continue;
      }

      // Build group key
      const groupKey = groupBy.map(col => String(row[col] || '')).join('|');

      if (!groups.has(groupKey)) {
        groups.set(groupKey, {
          key: groupKey,
          values: groupBy.reduce((acc, col) => {
            acc[col] = row[col];
            return acc;
          }, {}),
          rows: []
        });
      }

      groups.get(groupKey).rows.push(row);
    }

    // Apply aggregations
    const results = [];
    for (const group of groups.values()) {
      const result = { ...group.values };

      for (const agg of aggregations) {
        const { function: fn, column, alias } = agg;
        const values = group.rows.map(r => r[column]).filter(v => v !== null);

        let value = null;
        switch (fn.toUpperCase()) {
          case 'COUNT':
            value = group.rows.length;
            break;
          case 'SUM':
            value = values.reduce((sum, v) => sum + (Number(v) || 0), 0);
            break;
          case 'AVG':
          case 'AVERAGE':
            value = values.length > 0 
              ? values.reduce((sum, v) => sum + (Number(v) || 0), 0) / values.length
              : 0;
            break;
          case 'MIN':
            value = values.length > 0 ? Math.min(...values.map(v => Number(v) || 0)) : null;
            break;
          case 'MAX':
            value = values.length > 0 ? Math.max(...values.map(v => Number(v) || 0)) : null;
            break;
          default:
            value = null;
        }

        result[alias || `${fn}_${column}`] = value;
      }

      results.push(result);
    }

    return {
      columns: [...groupBy, ...aggregations.map(a => a.alias || `${a.function}_${a.column}`)],
      rows: results,
      count: results.length
    };
  }

  /**
   * Get table statistics
   */
  async getTableStats(tableName) {
    await this.initialize();

    const table = this.tables.get(tableName);
    if (!table) {
      throw new Error(`Table ${tableName} not found`);
    }

    if (!this.columns.has(tableName)) {
      await this.loadColumns(tableName);
    }

    const columnData = this.columns.get(tableName);
    const stats = {
      name: tableName,
      rowCount: table.rowCount,
      columnCount: Object.keys(columnData).length,
      columns: {}
    };

    for (const [colName, col] of Object.entries(columnData)) {
      stats.columns[colName] = {
        name: colName,
        type: col.type,
        nullCount: col.nullCount,
        nonNullCount: col.data.length - col.nullCount
      };
    }

    return stats;
  }

  /**
   * List all tables
   */
  async listTables() {
    await this.initialize();

    return Array.from(this.tables.values()).map(table => ({
      name: table.name,
      rowCount: table.rowCount,
      columnCount: table.schema.length,
      createdAt: table.createdAt
    }));
  }

  /**
   * Delete table
   */
  async deleteTable(tableName) {
    await this.initialize();

    if (!this.tables.has(tableName)) {
      throw new Error(`Table ${tableName} not found`);
    }

    this.tables.delete(tableName);
    this.columns.delete(tableName);
    await this.storageManager.delete(`analytics:table:${tableName}`);

    // Delete column files
    const columnsPath = join(this.basePath, 'tables', tableName);
    // In production, would delete directory

    this.emit('table-deleted', { tableName });

    return { success: true };
  }

  /**
   * Save table metadata
   */
  async saveTable(tableName, table) {
    const tableData = {
      ...table,
      columns: undefined // Don't persist column data in metadata
    };
    await this.storageManager.put(`analytics:table:${tableName}`, tableData);
  }

  /**
   * Save column data
   */
  async saveColumns(tableName, columns) {
    // In production, would save to column files
    // For now, save to storage
    await this.storageManager.put(`analytics:columns:${tableName}`, columns);
  }

  /**
   * Load table metadata
   */
  async loadColumns(tableName) {
    const columns = await this.storageManager.get(`analytics:columns:${tableName}`);
    if (columns) {
      this.columns.set(tableName, columns);
    }
  }

  /**
   * Load tables from storage
   */
  async loadTables() {
    try {
      // In production, would scan for analytics:table:* keys
      // For now, tables are loaded on-demand
    } catch (err) {
      console.warn('Failed to load tables:', err.message);
    }
  }
}

// Singleton instance
let columnarStorageInstance = null;

export function getColumnarStorage() {
  if (!columnarStorageInstance) {
    columnarStorageInstance = new ColumnarStorage();
  }
  return columnarStorageInstance;
}

