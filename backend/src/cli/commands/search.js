/**
 * Search Management Commands
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { apiRequest } from '../utils/api-client.js';
import { logger } from '../utils/logger.js';

export function registerSearchCommands(program) {
  const searchCmd = program
    .command('search')
    .description('Search operations');

  // Query search
  searchCmd
    .command('query <indexName> <query>')
    .description('Search an index with a query string')
    .option('-l, --limit <limit>', 'Maximum number of results', '10')
    .option('-o, --offset <offset>', 'Result offset', '0')
    .option('-m, --min-score <minScore>', 'Minimum relevance score', '0.0')
    .option('-j, --json', 'Output as JSON')
    .action(async (indexName, query, options) => {
      try {
        const response = await apiRequest('POST', `/api/search/index/${indexName}/search`, {
          query,
          limit: parseInt(options.limit),
          offset: parseInt(options.offset),
          minScore: parseFloat(options.minScore)
        });

        if (options.json) {
          console.log(JSON.stringify(response, null, 2));
          process.exit(0);
        }

        console.log(chalk.blue(`\n🔍 Search Results for "${query}" in index "${indexName}"\n`));
        console.log(`Total results: ${response.total}`);
        console.log(`Showing: ${response.results.length}\n`);

        if (response.results && response.results.length > 0) {
          for (const result of response.results) {
            console.log(chalk.green(`  Document: ${result.documentId}`));
            console.log(`    Score: ${result.score.toFixed(4)}`);
            console.log(`    Relevance: ${(result.relevance * 100).toFixed(2)}%`);
            if (result.matches && result.matches.length > 0) {
              console.log(`    Matches: ${result.matches.map(m => m.term).join(', ')}`);
            }
            console.log('');
          }
        } else {
          console.log(chalk.gray('  No results found'));
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error searching: ${err.message}`);
        process.exit(1);
      }
    });

  // List indexes
  searchCmd
    .command('indexes')
    .description('List all search indexes')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const response = await apiRequest('GET', '/api/search/indexes');

        if (options.json) {
          console.log(JSON.stringify(response.indexes || [], null, 2));
          process.exit(0);
        }

        console.log(chalk.blue('\n📚 Search Indexes\n'));

        if (response.indexes && response.indexes.length > 0) {
          for (const index of response.indexes) {
            console.log(`  ${index.name}`);
            console.log(`    Documents: ${index.documentCount}`);
            console.log(`    Terms: ${index.termCount}`);
            console.log(`    Created: ${new Date(index.createdAt).toLocaleString()}`);
            console.log('');
          }
        } else {
          console.log(chalk.gray('  No indexes found'));
        }

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error listing indexes: ${err.message}`);
        process.exit(1);
      }
    });

  // Get index stats
  searchCmd
    .command('stats <indexName>')
    .description('Get statistics for an index')
    .option('-j, --json', 'Output as JSON')
    .action(async (indexName, options) => {
      try {
        const response = await apiRequest('GET', `/api/search/index/${indexName}/stats`);

        if (options.json) {
          console.log(JSON.stringify(response.stats, null, 2));
          process.exit(0);
        }

        console.log(chalk.blue(`\n📊 Index Statistics: ${indexName}\n`));
        const stats = response.stats;
        console.log(`  Documents: ${stats.documentCount}`);
        console.log(`  Terms: ${stats.termCount}`);
        console.log(`  Segments: ${stats.segmentCount}`);
        console.log(`  Created: ${new Date(stats.createdAt).toLocaleString()}`);

        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error getting stats: ${err.message}`);
        process.exit(1);
      }
    });
}

