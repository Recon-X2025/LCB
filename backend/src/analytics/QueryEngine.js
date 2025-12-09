/**
 * SQL-like Query Engine for Analytics
 */

import { getColumnarStorage } from './ColumnarStorage.js';

export class QueryEngine {
  constructor() {
    this.storage = null;
  }

  /**
   * Initialize query engine
   */
  async initialize() {
    this.storage = getColumnarStorage();
    await this.storage.initialize();
  }

  /**
   * Parse and execute SQL-like query
   */
  async execute(query) {
    await this.initialize();

    const parsed = this.parse(query);
    return await this.executeParsed(parsed);
  }

  /**
   * Parse SQL-like query
   */
  parse(query) {
    const normalized = query.trim().replace(/\s+/g, ' ');
    const upper = normalized.toUpperCase();

    // Simple SQL parser (subset)
    if (upper.startsWith('SELECT')) {
      return this.parseSelect(normalized);
    } else if (upper.startsWith('INSERT')) {
      return this.parseInsert(normalized);
    } else if (upper.startsWith('CREATE TABLE')) {
      return this.parseCreateTable(normalized);
    } else {
      throw new Error(`Unsupported query type: ${query}`);
    }
  }

  /**
   * Parse SELECT query
   */
  parseSelect(query) {
    // SELECT columns FROM table [WHERE condition] [ORDER BY column [ASC|DESC]] [LIMIT n] [OFFSET n]
    const selectMatch = query.match(/SELECT\s+(.+?)\s+FROM\s+(\w+)/i);
    if (!selectMatch) {
      throw new Error('Invalid SELECT query');
    }

    const columns = selectMatch[1].split(',').map(c => c.trim());
    const table = selectMatch[2];

    const parsed = {
      type: 'SELECT',
      table,
      columns: columns[0] === '*' ? '*' : columns
    };

    // WHERE clause
    const whereMatch = query.match(/WHERE\s+(.+?)(?:\s+ORDER\s+BY|\s+LIMIT|\s+OFFSET|$)/i);
    if (whereMatch) {
      parsed.where = this.parseWhere(whereMatch[1]);
    }

    // ORDER BY clause
    const orderByMatch = query.match(/ORDER\s+BY\s+(.+?)(?:\s+LIMIT|\s+OFFSET|$)/i);
    if (orderByMatch) {
      parsed.orderBy = this.parseOrderBy(orderByMatch[1]);
    }

    // LIMIT clause
    const limitMatch = query.match(/LIMIT\s+(\d+)/i);
    if (limitMatch) {
      parsed.limit = parseInt(limitMatch[1]);
    }

    // OFFSET clause
    const offsetMatch = query.match(/OFFSET\s+(\d+)/i);
    if (offsetMatch) {
      parsed.offset = parseInt(offsetMatch[1]);
    }

    // GROUP BY clause
    const groupByMatch = query.match(/GROUP\s+BY\s+(.+?)(?:\s+ORDER\s+BY|\s+LIMIT|\s+OFFSET|$)/i);
    if (groupByMatch) {
      parsed.groupBy = groupByMatch[1].split(',').map(c => c.trim());
    }

    // Aggregations (COUNT, SUM, AVG, etc.)
    const aggMatch = query.match(/(COUNT|SUM|AVG|MIN|MAX)\s*\(\s*(\w+)\s*\)/gi);
    if (aggMatch) {
      parsed.aggregations = aggMatch.map(agg => {
        const match = agg.match(/(\w+)\s*\(\s*(\w+)\s*\)/i);
        return {
          function: match[1],
          column: match[2],
          alias: null
        };
      });
    }

    return parsed;
  }

  /**
   * Parse WHERE clause
   */
  parseWhere(whereClause) {
    // Simple WHERE parser - supports: column = value, column > value, etc.
    const conditions = {};

    // Split by AND
    const andParts = whereClause.split(/\s+AND\s+/i);
    
    for (const part of andParts) {
      const trimmed = part.trim();
      
      // Match operators: =, !=, <>, >, >=, <, <=, LIKE, IN
      const opMatch = trimmed.match(/(\w+)\s*(=|!=|<>|>=|<=|>|<|LIKE|IN|NOT\s+IN)\s*(.+)/i);
      if (opMatch) {
        const column = opMatch[1].trim();
        const operator = opMatch[2].trim().toUpperCase();
        let value = opMatch[3].trim();

        // Remove quotes
        if ((value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))) {
          value = value.slice(1, -1);
        }

        // Parse IN clause
        if (operator === 'IN' || operator === 'NOT IN') {
          value = value.replace(/[()]/g, '').split(',').map(v => v.trim());
        } else {
          // Try to parse as number
          if (!isNaN(value) && value !== '') {
            value = Number(value);
          }
        }

        conditions[column] = { op: operator, value };
      } else {
        // Simple equality: column = value
        const eqMatch = trimmed.match(/(\w+)\s*=\s*(.+)/);
        if (eqMatch) {
          let value = eqMatch[2].trim();
          if ((value.startsWith('"') && value.endsWith('"')) ||
              (value.startsWith("'") && value.endsWith("'"))) {
            value = value.slice(1, -1);
          }
          if (!isNaN(value) && value !== '') {
            value = Number(value);
          }
          conditions[eqMatch[1].trim()] = value;
        }
      }
    }

    return conditions;
  }

  /**
   * Parse ORDER BY clause
   */
  parseOrderBy(orderByClause) {
    const orders = [];
    const parts = orderByClause.split(',');

    for (const part of parts) {
      const trimmed = part.trim();
      const match = trimmed.match(/(\w+)(?:\s+(ASC|DESC))?/i);
      if (match) {
        orders.push({
          column: match[1],
          direction: (match[2] || 'ASC').toUpperCase()
        });
      }
    }

    return orders;
  }

  /**
   * Parse INSERT query
   */
  parseInsert(query) {
    // INSERT INTO table (col1, col2) VALUES (val1, val2)
    const insertMatch = query.match(/INSERT\s+INTO\s+(\w+)\s*\((.+?)\)\s*VALUES\s*\((.+?)\)/i);
    if (!insertMatch) {
      throw new Error('Invalid INSERT query');
    }

    const table = insertMatch[1];
    const columns = insertMatch[2].split(',').map(c => c.trim());
    const values = insertMatch[3].split(',').map(v => {
      let val = v.trim();
      if ((val.startsWith('"') && val.endsWith('"')) ||
          (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      } else if (!isNaN(val) && val !== '') {
        val = Number(val);
      }
      return val;
    });

    const row = {};
    for (let i = 0; i < columns.length; i++) {
      row[columns[i]] = values[i];
    }

    return {
      type: 'INSERT',
      table,
      row
    };
  }

  /**
   * Parse CREATE TABLE query
   */
  parseCreateTable(query) {
    // CREATE TABLE table (col1 TYPE, col2 TYPE)
    const createMatch = query.match(/CREATE\s+TABLE\s+(\w+)\s*\((.+?)\)/i);
    if (!createMatch) {
      throw new Error('Invalid CREATE TABLE query');
    }

    const table = createMatch[1];
    const columns = createMatch[2].split(',').map(col => {
      const parts = col.trim().split(/\s+/);
      return {
        name: parts[0],
        type: parts[1] || 'string',
        nullable: !col.toUpperCase().includes('NOT NULL')
      };
    });

    return {
      type: 'CREATE_TABLE',
      table,
      schema: { columns }
    };
  }

  /**
   * Execute parsed query
   */
  async executeParsed(parsed) {
    switch (parsed.type) {
      case 'SELECT':
        if (parsed.groupBy || parsed.aggregations) {
          return await this.storage.aggregate(parsed.table, {
            groupBy: parsed.groupBy || [],
            aggregations: parsed.aggregations || [],
            where: parsed.where
          });
        } else {
          return await this.storage.query(parsed.table, {
            columns: parsed.columns,
            where: parsed.where,
            orderBy: parsed.orderBy,
            limit: parsed.limit,
            offset: parsed.offset || 0
          });
        }

      case 'INSERT':
        return await this.storage.insert(parsed.table, parsed.row);

      case 'CREATE_TABLE':
        return await this.storage.createTable(parsed.table, parsed.schema);

      default:
        throw new Error(`Unsupported query type: ${parsed.type}`);
    }
  }
}

// Singleton instance
let queryEngineInstance = null;

export function getQueryEngine() {
  if (!queryEngineInstance) {
    queryEngineInstance = new QueryEngine();
  }
  return queryEngineInstance;
}

