/**
 * ML Platform Commands
 * Phases 85-88: ML Platform
 */

import { logger } from '../utils/logger.js';
import chalk from 'chalk';

export function registerMLCommands(program) {
  const mlCmd = program.command('ml').description('ML platform management');
  
  mlCmd.command('experiments').option('-j, --json', 'JSON output').action(async (options) => {
    try {
      const { getTrainingPipeline } = await import('../../ml/TrainingPipeline.js');
      const training = getTrainingPipeline();
      await training.initialize();
      const experiments = await training.listExperiments();
      if (options.json) {
        console.log(JSON.stringify(experiments, null, 2));
      } else {
        console.log(chalk.blue(`\nExperiments (${experiments.length})\n`));
        for (const exp of experiments) {
          console.log(`${exp.id}: ${exp.name} (${exp.status})`);
        }
      }
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
  
  mlCmd.command('optimize').option('-m, --model-id <modelId>', 'Model ID').action(async (options) => {
    try {
      const { getAutoML } = await import('../../ml/AutoML.js');
      const automl = getAutoML();
      await automl.initialize();
      const optimization = await automl.optimizeModel(options.modelId, {});
      logger.success(`✓ Model optimization started: ${optimization.id}`);
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
  
  mlCmd.command('serve').option('-m, --model-id <modelId>', 'Model ID').option('-v, --version <version>', 'Version').action(async (options) => {
    try {
      const { getInferenceEngine } = await import('../../ml/InferenceEngine.js');
      const inference = getInferenceEngine();
      await inference.initialize();
      const serving = await inference.serveModel(options.modelId, options.version, {});
      logger.success(`✓ Model serving started: ${serving.id}`);
      process.exit(0);
    } catch (err) {
      logger.error(`✗ Error: ${err.message}`);
      process.exit(1);
    }
  });
}

