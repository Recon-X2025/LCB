/**
 * Analytics Management Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { apiRequest } from '../utils/api-client.js';
import { logger } from '../utils/logger.js';

export function registerAnalyticsCommands(program) {
  const analyticsCmd = program
    .command('analytics')
    .description('Analytics operations');

  // Run query
  analyticsCmd
    .command('run <query>')
    .description('Execute a SQL-like query')
    .option('-j, --json', 'Output as JSON')
    .action(async (query, options) => {
      try {
        const response = await apiRequest('POST', '/api/analytics/query', { query });

        if (options.json) {
          console.log(JSON.stringify(response, null, 2));
          process.exit(0);
        }

        console.log(chalk.blue(`\n📊 Query Results\n`));

        if (response.columns && response.rows) {
          // Display as table
          const columns = response.columns;
          const rows = response.rows;

          // Calculate column widths
          const widths = columns.map(col => {
            const headerWidth = col.length;
            const dataWidth = Math.max(...rows.map(row => String(row[col] || '').length));
            return Math.max(headerWidth, dataWidth, 10);
          });

          // Print header
          const header = columns.map((col, i) => col.padEnd(widths[i])).join(' | ');
          console.log(chalk.bold(header));
          console.log(columns.map((_, i) => '-'.repeat(widths[i])).join('-+-'));

          // Print rows
          for (const row of rows.slice(0, 100)) { // Limit to 100 rows for display
            const rowStr = columns.map((col, i) => String(row[col] || '').padEnd(widths[i])).join(' | ');
            console.log(rowStr);
          }

          if (rows.length > 100) {
            console.log(chalk.gray(`\n... and ${rows.length - 100} more rows`));
          }

          console.log(chalk.gray(`\nTotal: ${response.count || rows.length} rows`));
        } else {
          console.log(JSON.stringify(response, null, 2));
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error executing query: ${err.message}`);
        process.exit(1);
      }
    });

  // List tables
  analyticsCmd
    .command('tables')
    .description('List all analytics tables')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const response = await apiRequest('GET', '/api/analytics/tables');

        if (options.json) {
          console.log(JSON.stringify(response.tables || [], null, 2));
          process.exit(0);
        }

        console.log(chalk.blue('\n📊 Analytics Tables\n'));

        if (response.tables && response.tables.length > 0) {
          for (const table of response.tables) {
            console.log(`  ${table.name}`);
            console.log(`    Rows: ${table.rowCount}`);
            console.log(`    Columns: ${table.columnCount}`);
            console.log(`    Created: ${new Date(table.createdAt).toLocaleString()}`);
            console.log('');
          }
        } else {
          console.log(chalk.gray('  No tables found'));
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error listing tables: ${err.message}`);
        process.exit(1);
      }
    });

  // Get table stats
  analyticsCmd
    .command('stats <tableName>')
    .description('Get statistics for a table')
    .option('-j, --json', 'Output as JSON')
    .action(async (tableName, options) => {
      try {
        const response = await apiRequest('GET', `/api/analytics/tables/${tableName}/stats`);

        if (options.json) {
          console.log(JSON.stringify(response.stats, null, 2));
          process.exit(0);
        }

        console.log(chalk.blue(`\n📊 Table Statistics: ${tableName}\n`));
        const stats = response.stats;
        console.log(`  Rows: ${stats.rowCount}`);
        console.log(`  Columns: ${stats.columnCount}`);
        console.log('\n  Column Details:');
        for (const [colName, colStats] of Object.entries(stats.columns)) {
          console.log(`    ${colName} (${colStats.type})`);
          console.log(`      Non-null: ${colStats.nonNullCount}`);
          console.log(`      Null: ${colStats.nullCount}`);
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error getting stats: ${err.message}`);
        process.exit(1);
      }
    });
}

