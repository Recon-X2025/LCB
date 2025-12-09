/**
 * Model Management Commands
 * Safe, optional support for packaging small ML models for local inference
 */

import { Command } from 'commander';
import chalk from 'chalk';
import { logger } from '../utils/logger.js';
import { existsSync } from 'fs';
import { readFile, writeFile, unlink } from 'fs/promises';
import { exec } from 'child_process';
import { promisify } from 'util';
import { join } from 'path';

const execAsync = promisify(exec);

export function registerModelCommands(program) {
  const modelCmd = program
    .command('model')
    .alias('models')
    .description('Manage ML models (packaging and inspection)');

  // Package model
  modelCmd
    .command('package <dir>')
    .description('Package a model directory into .lcbmodel format')
    .option('-o, --out <file>', 'Output .lcbmodel file path')
    .option('-k, --key <key>', 'Private key path for signing (optional)')
    .option('--name <name>', 'Model name')
    .option('--description <description>', 'Model description')
    .option('--version <version>', 'Model version', '1.0.0')
    .option('--framework <framework>', 'ML framework (e.g., pytorch, tensorflow, onnx)')
    .action(async (dir, options) => {
      try {
        if (!existsSync(dir)) {
          logger.error(`✗ Model directory not found: ${dir}`);
          process.exit(1);
        }

        // Determine output path
        const outputPath = options.out || `${dir}.lcbmodel`;
        
        logger.info(`Packaging model from ${dir}...`);

        // Use Python SDK packager
        const pythonScript = join(process.cwd(), 'sdks', 'python', 'localcloud', 'models', 'packager.py');
        const packagerPath = join(process.cwd(), 'sdks', 'python', 'localcloud', 'models');
        
        // Build metadata JSON
        const metadata = {};
        if (options.name) metadata.name = options.name;
        if (options.description) metadata.description = options.description;
        if (options.version) metadata.version = options.version;
        if (options.framework) metadata.framework = options.framework;

        // Create Python command
        const metadataJson = JSON.stringify(metadata).replace(/"/g, '\\"');
        const keyArg = options.key ? `--key "${options.key}"` : '';
        
        const pythonCmd = `
import sys
import os
sys.path.insert(0, '${packagerPath}')
from packager import ModelPackager

packager = ModelPackager()
metadata = ${JSON.stringify(metadata)}
packager.package(
    '${dir}',
    '${outputPath}',
    private_key_path=${options.key ? `'${options.key}'` : 'None'},
    metadata=metadata
)
print(f"✓ Model packaged: ${outputPath}")
`;

        // Write temporary Python script
        const tempScript = join(process.cwd(), 'temp_package_model.py');
        await writeFile(tempScript, pythonCmd);

        try {
          // Execute Python script
          const { stdout, stderr } = await execAsync(`python3 ${tempScript}`);
          if (stdout) console.log(stdout);
          if (stderr && !stderr.includes('WARNING')) console.error(stderr);

          logger.success(`✓ Model packaged: ${outputPath}`);
          process.exit(0);
        } finally {
          // Clean up temp script
          if (existsSync(tempScript)) {
            await unlink(tempScript);
          }
        }
      } catch (err) {
        logger.error(`✗ Error packaging model: ${err.message}`);
        if (err.stdout) console.log(err.stdout);
        if (err.stderr) console.error(err.stderr);
        process.exit(1);
      }
    });

  // Inspect model
  modelCmd
    .command('inspect <file>')
    .description('Inspect a .lcbmodel package')
    .option('-k, --key <key>', 'Public key path for signature verification (optional)')
    .option('-j, --json', 'Output as JSON')
    .action(async (file, options) => {
      try {
        if (!existsSync(file)) {
          logger.error(`✗ Model file not found: ${file}`);
          process.exit(1);
        }

        if (!file.endsWith('.lcbmodel')) {
          logger.error(`✗ File must have .lcbmodel extension: ${file}`);
          process.exit(1);
        }

        logger.info(`Inspecting model: ${file}...`);

        // Use Python SDK inspector
        const packagerPath = join(process.cwd(), 'sdks', 'python', 'localcloud', 'models');
        
        const pythonCmd = `
import sys
import json
import os
sys.path.insert(0, '${packagerPath}')
from packager import ModelInspector

inspector = ModelInspector()
result = inspector.inspect(
    '${file}',
    public_key_path=${options.key ? `'${options.key}'` : 'None'}
)
print(json.dumps(result, indent=2))
`;

        // Write temporary Python script
        const tempScript = join(process.cwd(), 'temp_inspect_model.py');
        await writeFile(tempScript, pythonCmd);

        try {
          // Execute Python script
          const { stdout, stderr } = await execAsync(`python3 ${tempScript}`);
          
          if (stderr && !stderr.includes('WARNING')) {
            console.error(stderr);
          }

          const result = JSON.parse(stdout);

          if (options.json) {
            console.log(JSON.stringify(result, null, 2));
            process.exit(0);
          }

          // Pretty print
          console.log(chalk.blue('\n📦 Model Information\n'));
          console.log(chalk.bold('Path:'), result.path);
          console.log(chalk.bold('ID:'), result.metadata.id);
          console.log(chalk.bold('Name:'), result.metadata.name);
          console.log(chalk.bold('Version:'), result.metadata.version);
          console.log(chalk.bold('Framework:'), result.metadata.framework);
          console.log(chalk.bold('Description:'), result.metadata.description || '(none)');
          console.log(chalk.bold('Created:'), result.metadata.created);
          console.log(chalk.bold('Total Size:'), formatBytes(result.metadata.total_size));
          console.log(chalk.bold('Files:'), result.metadata.files.length);

          if (result.signature) {
            const sigStatus = result.signature_valid === true 
              ? chalk.green('✓ Valid')
              : result.signature_valid === false
              ? chalk.red('✗ Invalid')
              : chalk.yellow('? Not verified');
            console.log(chalk.bold('Signature:'), sigStatus);
          } else {
            console.log(chalk.bold('Signature:'), chalk.gray('Not signed'));
          }

          if (result.checksum_errors.length > 0) {
            console.log(chalk.red('\n✗ Checksum Errors:'));
            for (const error of result.checksum_errors) {
              console.log(chalk.red(`  - ${error}`));
            }
          } else {
            console.log(chalk.green('\n✓ All checksums valid'));
          }

          if (result.valid) {
            logger.success('\n✓ Model package is valid');
          } else {
            logger.error('\n✗ Model package has errors');
            process.exit(1);
          }

          process.exit(0);
        } finally {
          // Clean up temp script
          if (existsSync(tempScript)) {
            await unlink(tempScript);
          }
        }
      } catch (err) {
        logger.error(`✗ Error inspecting model: ${err.message}`);
        if (err.stdout) console.log(err.stdout);
        if (err.stderr) console.error(err.stderr);
        process.exit(1);
      }
    });
  
  // Policy management
  modelCmd
    .command('policy')
    .description('Manage model policies')
    .action(() => {
      modelCmd.outputHelp();
    });
  
  // Set policy
  modelCmd
    .command('policy set <tenant>')
    .description('Set policy for tenant')
    .option('-f, --file <file>', 'Policy file (JSON)')
    .option('-r, --rule <rule>', 'Add rule (JSON string)')
    .action(async (tenant, options) => {
      try {
        const { getModelPolicyEngine } = await import('../../policy/ModelPolicyEngine.js');
        const policyEngine = getModelPolicyEngine();
        await policyEngine.initialize();
        
        let policy;
        
        if (options.file) {
          // Load from file
          if (!existsSync(options.file)) {
            logger.error(`✗ Policy file not found: ${options.file}`);
            process.exit(1);
          }
          
          const policyContent = await readFile(options.file, 'utf-8');
          policy = JSON.parse(policyContent);
        } else if (options.rule) {
          // Create policy from rule
          const rule = JSON.parse(options.rule);
          policy = {
            tenant,
            rules: [rule],
            createdAt: new Date().toISOString()
          };
        } else {
          logger.error('✗ Either --file or --rule must be provided');
          process.exit(1);
        }
        
        await policyEngine.setPolicy(tenant, policy);
        logger.success(`✓ Policy set for tenant: ${tenant}`);
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error setting policy: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Get policy
  modelCmd
    .command('policy get <tenant>')
    .description('Get policy for tenant')
    .option('-j, --json', 'Output as JSON')
    .action(async (tenant, options) => {
      try {
        const { getModelPolicyEngine } = await import('../../policy/ModelPolicyEngine.js');
        const policyEngine = getModelPolicyEngine();
        await policyEngine.initialize();
        
        const policy = await policyEngine.getPolicy(tenant);
        
        if (!policy) {
          logger.error(`✗ No policy found for tenant: ${tenant}`);
          process.exit(1);
        }
        
        if (options.json) {
          console.log(JSON.stringify(policy, null, 2));
        } else {
          console.log(chalk.blue(`\n📋 Policy for tenant: ${tenant}\n`));
          console.log(chalk.bold('Rules:'), policy.rules?.length || 0);
          
          if (policy.rules && policy.rules.length > 0) {
            console.log('\nRules:');
            for (const rule of policy.rules) {
              console.log(chalk.gray(`  - ${rule.id}: ${rule.type} -> ${rule.action}`));
              if (rule.name) {
                console.log(chalk.gray(`    Name: ${rule.name}`));
              }
            }
          }
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error getting policy: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Delete policy
  modelCmd
    .command('policy delete <tenant>')
    .description('Delete policy for tenant')
    .action(async (tenant) => {
      try {
        const { getModelPolicyEngine } = await import('../../policy/ModelPolicyEngine.js');
        const policyEngine = getModelPolicyEngine();
        await policyEngine.initialize();
        
        await policyEngine.deletePolicy(tenant);
        logger.success(`✓ Policy deleted for tenant: ${tenant}`);
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error deleting policy: ${err.message}`);
        process.exit(1);
      }
    });
  
  // List policies
  modelCmd
    .command('policy list')
    .description('List all policies')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const { getModelPolicyEngine } = await import('../../policy/ModelPolicyEngine.js');
        const policyEngine = getModelPolicyEngine();
        await policyEngine.initialize();
        
        const storageManager = policyEngine.storageManager;
        const policies = await storageManager.list('model-policy:');
        
        if (options.json) {
          const policyList = [];
          for (const key of policies) {
            const tenant = key.replace('model-policy:', '');
            const policy = await policyEngine.getPolicy(tenant);
            if (policy) {
              policyList.push({ tenant, ruleCount: policy.rules?.length || 0 });
            }
          }
          console.log(JSON.stringify(policyList, null, 2));
        } else {
          console.log(chalk.blue('\n📋 Model Policies\n'));
          
          if (policies.length === 0) {
            console.log(chalk.gray('  No policies defined'));
          } else {
            for (const key of policies) {
              const tenant = key.replace('model-policy:', '');
              const policy = await policyEngine.getPolicy(tenant);
              if (policy) {
                console.log(`  ${tenant}: ${policy.rules?.length || 0} rules`);
              }
            }
          }
        }
        
        process.exit(0);
      } catch (err) {
        logger.error(`✗ Error listing policies: ${err.message}`);
        process.exit(1);
      }
    });
  
  // Test model
  modelCmd
    .command('test <file>')
    .description('Test a packaged model locally with mocked inputs')
    .option('-i, --input <input>', 'Input data (JSON string or file path)')
    .option('-f, --framework <framework>', 'Override framework detection')
    .option('-m, --mock <count>', 'Generate mock inputs (count)', '5')
    .option('-s, --suite <file>', 'Test suite file (JSON)')
    .option('-j, --json', 'Output as JSON')
    .action(async (file, options) => {
      try {
        if (!existsSync(file)) {
          logger.error(`✗ Model file not found: ${file}`);
          process.exit(1);
        }

        if (!file.endsWith('.lcbmodel')) {
          logger.error(`✗ File must have .lcbmodel extension: ${file}`);
          process.exit(1);
        }

        logger.info(`Testing model: ${file}...`);

        // Use Python SDK tester
        const packagerPath = join(process.cwd(), 'sdks', 'python', 'localcloud', 'models');
        
        let pythonCmd;
        
        if (options.suite) {
          // Run test suite
          if (!existsSync(options.suite)) {
            logger.error(`✗ Test suite file not found: ${options.suite}`);
            process.exit(1);
          }
          
          const suiteContent = await readFile(options.suite, 'utf-8');
          const testCases = JSON.parse(suiteContent);
          
          pythonCmd = `
import sys
import json
import os
sys.path.insert(0, '${packagerPath}')
from tester import run_test_suite

test_cases = ${JSON.stringify(testCases)}
result = run_test_suite('${file}', test_cases)
print(json.dumps(result, indent=2))
`;
        } else if (options.input) {
          // Test with specific input
          let inputData;
          
          // Check if it's a file path
          if (existsSync(options.input)) {
            const inputContent = await readFile(options.input, 'utf-8');
            inputData = JSON.parse(inputContent);
          } else {
            // Try to parse as JSON string
            try {
              inputData = JSON.parse(options.input);
            } catch {
              logger.error(`✗ Invalid input: ${options.input}. Must be JSON string or file path.`);
              process.exit(1);
            }
          }
          
          pythonCmd = `
import sys
import json
import os
sys.path.insert(0, '${packagerPath}')
from tester import test_model

input_data = ${JSON.stringify(inputData)}
result = test_model('${file}', input_data, ${options.framework ? `'${options.framework}'` : 'None'})
print(json.dumps(result, indent=2))
`;
        } else {
          // Generate and test with mock inputs
          const mockCount = parseInt(options.mock) || 5;
          
          pythonCmd = `
import sys
import json
import os
sys.path.insert(0, '${packagerPath}')
from tester import ModelTester

with ModelTester('${file}') as tester:
    mock_inputs = tester.generate_mock_inputs(${mockCount})
    results = tester.test_batch(mock_inputs)
    print(json.dumps({
        "total": len(results),
        "successful": sum(1 for r in results if r.get('success')),
        "failed": sum(1 for r in results if not r.get('success')),
        "results": results
    }, indent=2))
`;
        }

        // Write temporary Python script
        const tempScript = join(process.cwd(), 'temp_test_model.py');
        await writeFile(tempScript, pythonCmd);

        try {
          // Execute Python script
          const { stdout, stderr } = await execAsync(`python3 ${tempScript}`);
          
          if (stderr && !stderr.includes('WARNING')) {
            console.error(stderr);
          }

          const result = JSON.parse(stdout);

          if (options.json) {
            console.log(JSON.stringify(result, null, 2));
            process.exit(0);
          }

          // Pretty print
          if (result.results) {
            // Test suite or batch results
            console.log(chalk.blue('\n🧪 Test Results\n'));
            console.log(chalk.bold('Total:'), result.total || result.results.length);
            console.log(chalk.green('Passed:'), result.passed || result.successful || 0);
            console.log(chalk.red('Failed:'), result.failed || 0);
            
            console.log(chalk.blue('\nResults:\n'));
            for (const testResult of result.results) {
              const status = testResult.success ? chalk.green('✓') : chalk.red('✗');
              console.log(`${status} Test ${testResult.testCase || 'N/A'}:`);
              if (testResult.success) {
                console.log(chalk.gray(`  Output: ${JSON.stringify(testResult.output).substring(0, 100)}...`));
              } else {
                console.log(chalk.red(`  Error: ${testResult.error}`));
              }
            }
          } else {
            // Single test result
            console.log(chalk.blue('\n🧪 Test Result\n'));
            if (result.success) {
              console.log(chalk.green('✓ Test passed'));
              console.log(chalk.bold('Input:'), JSON.stringify(result.input).substring(0, 100));
              console.log(chalk.bold('Output:'), JSON.stringify(result.output).substring(0, 100));
              if (result.executionTime) {
                console.log(chalk.bold('Execution Time:'), `${result.executionTime.toFixed(2)}ms`);
              }
            } else {
              console.log(chalk.red('✗ Test failed'));
              console.log(chalk.bold('Input:'), JSON.stringify(result.input).substring(0, 100));
              console.log(chalk.red('Error:'), result.error);
            }
          }

          process.exit(0);
        } finally {
          // Clean up temp script
          if (existsSync(tempScript)) {
            await unlink(tempScript);
          }
        }
      } catch (err) {
        logger.error(`✗ Error testing model: ${err.message}`);
        if (err.stdout) console.log(err.stdout);
        if (err.stderr) console.error(err.stderr);
        process.exit(1);
      }
    });
  
  // License management
  modelCmd
    .command('license')
    .description('Manage model licenses')
    .action(() => {
      modelCmd.outputHelp();
    });
  
  // Activate license
  modelCmd
    .command('license activate <modelId>')
    .description('Activate license for a model')
    .option('-k, --key <key>', 'License key (base64)')
    .option('-f, --file <file>', 'License key file')
    .option('-p, --public-key <key>', 'Public key path for verification')
    .action(async (modelId, options) => {
      try {
        const packagerPath = join(process.cwd(), 'sdks', 'python', 'localcloud', 'models');
        
        let licenseKey;
        if (options.file) {
          if (!existsSync(options.file)) {
            logger.error(`✗ License file not found: ${options.file}`);
            process.exit(1);
          }
          licenseKey = await readFile(options.file, 'utf-8');
        } else if (options.key) {
          licenseKey = options.key;
        } else {
          logger.error('✗ Either --key or --file must be provided');
          process.exit(1);
        }
        
        const pythonCmd = `
import sys
import json
import os
sys.path.insert(0, '${packagerPath}')
from license import ModelLicenseManager

manager = ModelLicenseManager()
manager.initialize()

result = manager.activate_license(
    '${licenseKey.replace(/'/g, "\\'")}',
    '${modelId}',
    ${options.publicKey ? `'${options.publicKey}'` : 'None'}
)

print(json.dumps(result, indent=2))
`;
        
        const scriptPath = join(process.cwd(), 'temp_activate_license.py');
        await writeFile(scriptPath, pythonCmd);
        
        try {
          const { stdout, stderr } = await execAsync(`python3 ${scriptPath}`);
          
          if (stderr && !stderr.includes('WARNING')) {
            console.error(stderr);
          }
          
          const result = JSON.parse(stdout);
          
          if (result.success) {
            logger.success(`✓ License activated for model: ${modelId}`);
            console.log(chalk.blue('\nLicense Information:'));
            console.log(chalk.gray(`  Model ID: ${modelId}`));
            console.log(chalk.gray(`  Tenant: ${result.activation.tenant || 'default'}`));
            console.log(chalk.gray(`  Activated: ${result.activation.activatedAt}`));
            if (result.activation.expiresAt) {
              console.log(chalk.gray(`  Expires: ${result.activation.expiresAt}`));
            }
            if (result.remainingActivations !== undefined) {
              console.log(chalk.gray(`  Remaining Activations: ${result.remainingActivations}`));
            }
          } else {
            logger.error(`✗ License activation failed: ${result.error}`);
            process.exit(1);
          }
          
          process.exit(0);
        } finally {
          if (existsSync(scriptPath)) {
            await unlink(scriptPath);
          }
        }
      } catch (err) {
        logger.error(`✗ Error activating license: ${err.message}`);
        if (err.stdout) console.log(err.stdout);
        if (err.stderr) console.error(err.stderr);
        process.exit(1);
      }
    });
  
  // Check license
  modelCmd
    .command('license check <modelId>')
    .description('Check license status for a model')
    .option('-j, --json', 'Output as JSON')
    .action(async (modelId, options) => {
      try {
        const packagerPath = join(process.cwd(), 'sdks', 'python', 'localcloud', 'models');
        
        const pythonCmd = `
import sys
import json
import os
sys.path.insert(0, '${packagerPath}')
from license import ModelLicenseManager

manager = ModelLicenseManager()
manager.initialize()

result = manager.check_license('${modelId}')
print(json.dumps(result, indent=2))
`;
        
        const scriptPath = join(process.cwd(), 'temp_check_license.py');
        await writeFile(scriptPath, pythonCmd);
        
        try {
          const { stdout, stderr } = await execAsync(`python3 ${scriptPath}`);
          
          if (stderr && !stderr.includes('WARNING')) {
            console.error(stderr);
          }
          
          const result = JSON.parse(stdout);
          
          if (options.json) {
            console.log(JSON.stringify(result, null, 2));
          } else {
            if (result.licensed) {
              console.log(chalk.green(`✓ Model ${modelId} is licensed`));
              console.log(chalk.blue('\nLicense Details:'));
              console.log(chalk.gray(`  Tenant: ${result.tenant || 'default'}`));
              if (result.expiresAt) {
                console.log(chalk.gray(`  Expires: ${result.expiresAt}`));
              } else {
                console.log(chalk.gray(`  Expires: Never`));
              }
            } else {
              console.log(chalk.red(`✗ Model ${modelId} is not licensed`));
              if (result.error) {
                console.log(chalk.red(`  Error: ${result.error}`));
              }
            }
          }
          
          process.exit(0);
        } finally {
          if (existsSync(scriptPath)) {
            await unlink(scriptPath);
          }
        }
      } catch (err) {
        logger.error(`✗ Error checking license: ${err.message}`);
        process.exit(1);
      }
    });
  
  // List licenses
  modelCmd
    .command('license list')
    .description('List all activated licenses')
    .option('-j, --json', 'Output as JSON')
    .action(async (options) => {
      try {
        const packagerPath = join(process.cwd(), 'sdks', 'python', 'localcloud', 'models');
        
        const pythonCmd = `
import sys
import json
import os
sys.path.insert(0, '${packagerPath}')
from license import ModelLicenseManager

manager = ModelLicenseManager()
manager.initialize()

licenses = manager.list_licenses()
print(json.dumps(licenses, indent=2))
`;
        
        const scriptPath = join(process.cwd(), 'temp_list_licenses.py');
        await writeFile(scriptPath, pythonCmd);
        
        try {
          const { stdout, stderr } = await execAsync(`python3 ${scriptPath}`);
          
          if (stderr && !stderr.includes('WARNING')) {
            console.error(stderr);
          }
          
          const licenses = JSON.parse(stdout);
          
          if (options.json) {
            console.log(JSON.stringify(licenses, null, 2));
          } else {
            console.log(chalk.blue('\n📋 Activated Licenses\n'));
            
            if (Object.keys(licenses).length === 0) {
              console.log(chalk.gray('  No licenses activated'));
            } else {
              for (const [modelId, licenseInfo] of Object.entries(licenses)) {
                console.log(`  ${modelId}:`);
                console.log(chalk.gray(`    Activated: ${licenseInfo.activatedAt}`));
                if (licenseInfo.payload?.expiresAt) {
                  console.log(chalk.gray(`    Expires: ${licenseInfo.payload.expiresAt}`));
                }
              }
            }
          }
          
          process.exit(0);
        } finally {
          if (existsSync(scriptPath)) {
            await unlink(scriptPath);
          }
        }
      } catch (err) {
        logger.error(`✗ Error listing licenses: ${err.message}`);
        process.exit(1);
      }
    });
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
}

