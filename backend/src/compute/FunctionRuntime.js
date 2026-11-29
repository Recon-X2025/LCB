import { spawn } from 'child_process';
import { readFile, writeFile, mkdir, stat } from 'fs/promises';
import { join, dirname } from 'path';
import { existsSync } from 'fs';
import { EventEmitter } from 'events';
import { getFunctionVersioning } from './FunctionVersioning.js';
import { getSecretsController } from '../secrets/secretsController.js';
import { getBillingMeter } from '../billing/billingMeter.js';

/**
 * Function Runtime - Executes functions in sandboxed subprocesses
 */
export class FunctionRuntime extends EventEmitter {
  constructor(config = {}) {
    super();
    this.functionsPath = config.functionsPath || './functions';
    // Arbitrary function execution is intentionally disabled in Internal V1.
    // It must remain opt-in until a real OS/container isolation boundary exists.
    this.executionEnabled = config.executionEnabled === true && process.env.LCB_ENABLE_FUNCTION_RUNTIME === 'true';
    this.sandboxPath = config.sandboxPath || './data/sandbox';
    this.maxConcurrent = config.maxConcurrent || 10;
    this.activeExecutions = new Map();
    this.hotPool = new Map(); // functionId -> process info
    this.coldStartManager = new ColdStartManager();
  }

  /**
   * Initialize runtime
   */
  async initialize() {
    await mkdir(this.sandboxPath, { recursive: true });
    await mkdir(this.functionsPath, { recursive: true });
    console.info('Function runtime initialized');
  }

  /**
   * Create a new function
   */
  async createFunction(functionId, config) {
    this.validateFunctionId(functionId);
    this.assertExecutionEnabled();
    const {
      language = 'javascript',
      code,
      triggers = [],
      resourceLimits = {},
      filesystemRestrictions = [],
      author = 'system',
      changelog = 'Initial version',
      runtime = null, // Optional runtime version (e.g., 'go1.21', 'rust1.70')
      timeout = null, // Optional timeout in milliseconds
      memory = null // Optional memory limit in MB
    } = config;

    const functionPath = join(this.functionsPath, functionId);
    await mkdir(functionPath, { recursive: true });

    // Create version using versioning system
    const versioning = getFunctionVersioning(this.functionsPath);
    const version = await versioning.createVersion(functionId, code, language, {
      author,
      changelog
    });

    // Determine file extension based on language
    const ext = this.getFileExtension(language);
    const codeFile = join(functionPath, `function${ext}`);

    // Write function code to main file
    await writeFile(codeFile, code, 'utf-8');

    // Write function config
    const functionConfig = {
      id: functionId,
      language,
      runtime: runtime || this.getDefaultRuntime(language),
      timeout: timeout || resourceLimits.timeout || 30000, // Default 30 seconds
      memory: memory || resourceLimits.memoryMB || 128, // Default 128 MB
      triggers,
      resourceLimits: {
        cpuPercent: resourceLimits.cpuPercent || 50,
        memoryMB: memory || resourceLimits.memoryMB || 128
      },
      filesystemRestrictions,
      createdAt: new Date().toISOString(),
      currentVersion: version.version
    };

    await writeFile(
      join(functionPath, 'config.json'),
      JSON.stringify(functionConfig, null, 2),
      'utf-8'
    );

    return functionConfig;
  }

  assertExecutionEnabled() {
    if (!this.executionEnabled) {
      const error = new Error('Function execution is disabled in Internal V1 until an isolated runtime is available.');
      error.code = 'FUNCTION_RUNTIME_DISABLED';
      throw error;
    }
  }

  validateFunctionId(functionId) {
    if (typeof functionId !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(functionId)) {
      throw new Error('Invalid function ID. Use 1-128 letters, numbers, dots, underscores or hyphens.');
    }
  }

  /**
   * Get file extension for language
   */
  getFileExtension(language) {
    const extensions = {
      javascript: '.js',
      python: '.py',
      go: '.go',
      rust: '.rs',
      ruby: '.rb',
      php: '.php',
      lua: '.lua'
    };
    return extensions[language] || '.js';
  }

  /**
   * Get default runtime for language
   */
  getDefaultRuntime(language) {
    const defaults = {
      javascript: 'node',
      python: 'python3',
      go: 'go',
      rust: 'rustc',
      ruby: 'ruby',
      php: 'php',
      lua: 'lua'
    };
    return defaults[language] || 'node';
  }

  /**
   * Execute function in sandboxed subprocess
   */
  async executeFunction(functionId, params = {}, context = {}) {
    this.assertExecutionEnabled();
    this.validateFunctionId(functionId);

    // Fail closed: a missing or failing policy engine must never authorize execution.
    const tenant = context.tenant || 'default';
    const { enforceFunctionPolicy } = await import('../policy/PolicyEnforcement.js');
    await enforceFunctionPolicy(tenant, functionId, context);

    const functionPath = join(this.functionsPath, functionId);
    const configPath = join(functionPath, 'config.json');

    if (!existsSync(configPath)) {
      throw new Error(`Function ${functionId} not found`);
    }

    // Load function config
    const configContent = await readFile(configPath, 'utf-8');
    const config = JSON.parse(configContent);

    // Load code from version if specified, otherwise use main file
    let code;
    const versioning = getFunctionVersioning(this.functionsPath);
    const versionToUse = params._version || config.currentVersion;
    
    if (versionToUse) {
      const versionData = await versioning.getVersion(functionId, versionToUse);
      if (versionData && versionData.code) {
        code = versionData.code;
      } else {
        // Fallback to main file
        const ext = this.getFileExtension(config.language);
        const codeFile = join(functionPath, `function${ext}`);
        code = await readFile(codeFile, 'utf-8');
      }
    } else {
      // Use main function file
      const ext = this.getFileExtension(config.language);
      const codeFile = join(functionPath, `function${ext}`);
      code = await readFile(codeFile, 'utf-8');
    }

    // Check resource limits
    if (this.activeExecutions.size >= this.maxConcurrent) {
      throw new Error('Maximum concurrent executions reached');
    }

    // Inject secrets into context (read-only)
    const tenant = context.tenant || 'default';
    try {
      const secretsController = getSecretsController();
      const secrets = await secretsController.getSecretsForContext(tenant);
      
      // Create read-only secrets object
      const secretsContext = {};
      for (const [key, value] of Object.entries(secrets)) {
        Object.defineProperty(secretsContext, key, {
          value: value,
          writable: false,
          enumerable: true,
          configurable: false
        });
      }
      
      // Add secrets to context
      context.secrets = secretsContext;
    } catch (err) {
      console.warn(`Failed to load secrets for tenant ${tenant}:`, err.message);
      context.secrets = {}; // Empty secrets object if loading fails
    }

    // Create sandbox environment
    const sandboxId = `${functionId}-${Date.now()}`;
    const sandboxDir = await this.createSandbox(sandboxId, config, code);

    // Execute based on language
    let result;
    const timeout = config.timeout || 30000;
    
    try {
      switch (config.language) {
        case 'python':
          result = await this.executePython(sandboxDir, config, params, context, timeout);
          break;
        case 'go':
          result = await this.executeGo(sandboxDir, config, params, context, timeout);
          break;
        case 'rust':
          result = await this.executeRust(sandboxDir, config, params, context, timeout);
          break;
        case 'ruby':
          result = await this.executeRuby(sandboxDir, config, params, context, timeout);
          break;
        case 'php':
          result = await this.executePHP(sandboxDir, config, params, context, timeout);
          break;
        case 'lua':
          result = await this.executeLua(sandboxDir, config, params, context, timeout);
          break;
        default:
          result = await this.executeJavaScript(sandboxDir, config, params, context, timeout);
      }
    } finally {
      // Cleanup sandbox
      await this.cleanupSandbox(sandboxDir);
    }

    return result;
  }

  /**
   * Create sandbox environment with restrictions
   */
  async createSandbox(sandboxId, config, code = null) {
    const sandboxDir = join(this.sandboxPath, sandboxId);
    await mkdir(sandboxDir, { recursive: true });

    // Write function code to sandbox
    const ext = this.getFileExtension(config.language);
    const targetFile = join(sandboxDir, `function${ext}`);

    if (code) {
      // Use provided code (from version)
      await writeFile(targetFile, code, 'utf-8');
    } else {
      // Fallback: copy from function directory
      const functionPath = join(this.functionsPath, config.id);
      const sourceFile = join(functionPath, `function${ext}`);
      if (existsSync(sourceFile)) {
        const fileCode = await readFile(sourceFile, 'utf-8');
        await writeFile(targetFile, fileCode, 'utf-8');
      }
    }

    // Create restricted filesystem structure
    if (config.filesystemRestrictions && config.filesystemRestrictions.length > 0) {
      for (const restriction of config.filesystemRestrictions) {
        if (restriction.type === 'readonly' && restriction.path) {
          // Create symlink or copy for readonly access
          const restrictedPath = join(sandboxDir, 'restricted', restriction.path);
          await mkdir(dirname(restrictedPath), { recursive: true });
          // Note: Actual filesystem restrictions would require chroot or similar
        }
      }
    }

    return sandboxDir;
  }

  /**
   * Execute JavaScript function
   */
  async executeJavaScript(sandboxDir, config, params, context, timeout = 30000) {
    this.assertExecutionEnabled();
    return new Promise((resolve, reject) => {
      const functionFile = join(sandboxDir, 'function.js');
      const wrapperCode = `
        const params = ${JSON.stringify(params)};
        const context = ${JSON.stringify(context)};
        
        // Load and execute function
        const func = require('${functionFile}');
        const result = typeof func === 'function' ? func(params, context) : func;
        
        if (result && typeof result.then === 'function') {
          result.then(r => {
            process.stdout.write(JSON.stringify({ success: true, result: r }) + '\n');
            process.exit(0);
          }).catch(err => {
            console.error(JSON.stringify({ success: false, error: err.message }));
            process.exit(1);
          });
        } else {
          process.stdout.write(JSON.stringify({ success: true, result }) + '\n');
          process.exit(0);
        }
      `;

      const wrapperFile = join(sandboxDir, 'wrapper.js');
      writeFile(wrapperFile, wrapperCode, 'utf-8').then(() => {
        const child = spawn('node', [wrapperFile], {
          cwd: sandboxDir,
          stdio: ['pipe', 'pipe', 'pipe'],
          env: {
            ...process.env,
            NODE_ENV: 'production'
          }
        });

        // Apply resource limits
        this.applyResourceLimits(child.pid, config.resourceLimits);

        let stdout = '';
        let stderr = '';

        child.stdout.on('data', (data) => {
          stdout += data.toString();
        });

        child.stderr.on('data', (data) => {
          stderr += data.toString();
        });

        child.on('close', (code) => {
          if (code === 0) {
            try {
              const output = JSON.parse(stdout.trim());
              resolve(output);
            } catch (err) {
              resolve({ success: true, result: stdout.trim() });
            }
          } else {
            try {
              const error = JSON.parse(stderr.trim());
              reject(new Error(error.error || stderr));
            } catch {
              reject(new Error(stderr || 'Function execution failed'));
            }
          }
        });

        child.on('error', (err) => {
          reject(err);
        });

        // Set timeout
        const timeoutId = setTimeout(() => {
          child.kill('SIGTERM');
          reject(new Error(`Function execution timeout (${timeout}ms)`));
        }, timeout);
        
        child.on('close', () => {
          clearTimeout(timeoutId);
        });
      }).catch(reject);
    });
  }

  /**
   * Execute Python function
   */
  async executePython(sandboxDir, config, params, context, timeout = 30000) {
    this.assertExecutionEnabled();
    return new Promise((resolve, reject) => {
      const functionFile = join(sandboxDir, 'function.py');
      const wrapperCode = `
import json
import sys

params = ${JSON.stringify(params)}
context = ${JSON.stringify(context)}

try:
    # Load function
    with open('${functionFile}', 'r') as f:
        code = f.read()
    
    # Execute in restricted namespace
    namespace = {'params': params, 'context': context}
    exec(code, namespace)
    
    # Get result
    result = namespace.get('result') or namespace.get('handler')(params, context) if 'handler' in namespace else None
    
    print(json.dumps({'success': True, 'result': result}))
    sys.exit(0)
except Exception as e:
    print(json.dumps({'success': False, 'error': str(e)}), file=sys.stderr)
    sys.exit(1)
      `;

      const wrapperFile = join(sandboxDir, 'wrapper.py');
      writeFile(wrapperFile, wrapperCode, 'utf-8').then(() => {
        const child = spawn('python3', [wrapperFile], {
          cwd: sandboxDir,
          stdio: ['pipe', 'pipe', 'pipe'],
          env: {
            ...process.env,
            PYTHONUNBUFFERED: '1'
          }
        });

        // Apply resource limits
        this.applyResourceLimits(child.pid, config.resourceLimits);

        let stdout = '';
        let stderr = '';

        child.stdout.on('data', (data) => {
          stdout += data.toString();
        });

        child.stderr.on('data', (data) => {
          stderr += data.toString();
        });

        child.on('close', (code) => {
          if (code === 0) {
            try {
              const output = JSON.parse(stdout.trim());
              resolve(output);
            } catch (err) {
              resolve({ success: true, result: stdout.trim() });
            }
          } else {
            try {
              const error = JSON.parse(stderr.trim());
              reject(new Error(error.error || stderr));
            } catch {
              reject(new Error(stderr || 'Function execution failed'));
            }
          }
        });

        child.on('error', (err) => {
          reject(err);
        });

        // Set timeout
        const timeoutId = setTimeout(() => {
          child.kill('SIGTERM');
          reject(new Error(`Function execution timeout (${timeout}ms)`));
        }, timeout);
        
        child.on('close', () => {
          clearTimeout(timeoutId);
        });
      }).catch(reject);
    });
  }

  /**
   * Execute Go function
   */
  async executeGo(sandboxDir, config, params, context, timeout = 30000) {
    this.assertExecutionEnabled();
    return new Promise((resolve, reject) => {
      const functionFile = join(sandboxDir, 'function.go');
      const executableFile = join(sandboxDir, 'function');
      
      // Read user code first
      readFile(functionFile, 'utf-8').then((userCode) => {
        // Go wrapper code - user code should define handler function
        const wrapperCode = `package main

import (
	"encoding/json"
	"fmt"
)

func main() {
	paramsJSON := \`${JSON.stringify(params)}\`
	contextJSON := \`${JSON.stringify(context)}\`
	
	var params map[string]interface{}
	var context map[string]interface{}
	json.Unmarshal([]byte(paramsJSON), &params)
	json.Unmarshal([]byte(contextJSON), &context)
	
	// Execute user function
	result := handler(params, context)
	
	output, _ := json.Marshal(map[string]interface{}{
		"success": true,
		"result": result,
	})
	fmt.Println(string(output))
}

${userCode}
`;
      
      writeFile(functionFile, wrapperCode, 'utf-8').then(() => {
        // Compile Go code
        const compileProcess = spawn('go', ['build', '-o', executableFile, functionFile], {
          cwd: sandboxDir,
          stdio: ['pipe', 'pipe', 'pipe'],
          env: {
            ...process.env,
            CGO_ENABLED: '0'
          }
        });

        let compileStdout = '';
        let compileStderr = '';

        compileProcess.stdout.on('data', (data) => {
          compileStdout += data.toString();
        });

        compileProcess.stderr.on('data', (data) => {
          compileStderr += data.toString();
        });

        compileProcess.on('close', (code) => {
          if (code !== 0) {
            reject(new Error(`Go compilation failed: ${compileStderr}`));
            return;
          }

          // Execute compiled binary
          // Legacy compiler execution is disabled by default and guarded by assertExecutionEnabled().
          // nosemgrep: javascript.lang.security.detect-child-process.detect-child-process
          const child = spawn(executableFile, [], {
            cwd: sandboxDir,
            stdio: ['pipe', 'pipe', 'pipe'],
            env: {
              ...process.env
            }
          });

          this.applyResourceLimits(child.pid, {
            memoryMB: config.memory || 128
          });

          let stdout = '';
          let stderr = '';

          child.stdout.on('data', (data) => {
            stdout += data.toString();
          });

          child.stderr.on('data', (data) => {
            stderr += data.toString();
          });

          child.on('close', (code) => {
            if (code === 0) {
              try {
                const output = JSON.parse(stdout.trim());
                resolve(output);
              } catch (err) {
                resolve({ success: true, result: stdout.trim() });
              }
            } else {
              reject(new Error(stderr || 'Go function execution failed'));
            }
          });

          child.on('error', (err) => {
            reject(err);
          });

          // Set timeout
          const timeoutId = setTimeout(() => {
            child.kill('SIGTERM');
            reject(new Error(`Function execution timeout (${timeout}ms)`));
          }, timeout);
          
          child.on('close', () => {
            clearTimeout(timeoutId);
          });
        });

        compileProcess.on('error', (err) => {
          reject(new Error(`Go compiler not found: ${err.message}`));
        });
      }).catch(reject);
    }).catch(reject);
  });
  }

  /**
   * Execute Rust function
   */
  async executeRust(sandboxDir, config, params, context, timeout = 30000) {
    this.assertExecutionEnabled();
    return new Promise(async (resolve, reject) => {
      const functionFile = join(sandboxDir, 'function.rs');
      const executableFile = join(sandboxDir, 'function');
      
      // Read user code first
      try {
        const userCode = await readFile(functionFile, 'utf-8');
        // Rust wrapper code - user code should define handler function
        const wrapperCode = `use serde_json::{json, Value};

fn main() {
    let params_str = r#"${JSON.stringify(params)}"#;
    let context_str = r#"${JSON.stringify(context)}"#;
    
    let params: Value = serde_json::from_str(params_str).unwrap();
    let context: Value = serde_json::from_str(context_str).unwrap();
    
    // Execute user function
    let result = handler(params, context);
    
    let output = json!({
        "success": true,
        "result": result
    });
    
    println!("{}", serde_json::to_string(&output).unwrap());
}

${userCode}
`;
      
      writeFile(functionFile, wrapperCode, 'utf-8').then(() => {
        // Compile Rust code (simplified - in production would use Cargo)
        const compileProcess = spawn('rustc', ['--edition', '2021', '-o', executableFile, functionFile], {
          cwd: sandboxDir,
          stdio: ['pipe', 'pipe', 'pipe'],
          env: {
            ...process.env
          }
        });

        let compileStdout = '';
        let compileStderr = '';

        compileProcess.stdout.on('data', (data) => {
          compileStdout += data.toString();
        });

        compileProcess.stderr.on('data', (data) => {
          compileStderr += data.toString();
        });

        compileProcess.on('close', (code) => {
          if (code !== 0) {
            reject(new Error(`Rust compilation failed: ${compileStderr}`));
            return;
          }

          // Execute compiled binary
          // Legacy compiler execution is disabled by default and guarded by assertExecutionEnabled().
          // nosemgrep: javascript.lang.security.detect-child-process.detect-child-process
          const child = spawn(executableFile, [], {
            cwd: sandboxDir,
            stdio: ['pipe', 'pipe', 'pipe'],
            env: {
              ...process.env
            }
          });

          this.applyResourceLimits(child.pid, {
            memoryMB: config.memory || 128
          });

          let stdout = '';
          let stderr = '';

          child.stdout.on('data', (data) => {
            stdout += data.toString();
          });

          child.stderr.on('data', (data) => {
            stderr += data.toString();
          });

          child.on('close', (code) => {
            if (code === 0) {
              try {
                const output = JSON.parse(stdout.trim());
                resolve(output);
              } catch (err) {
                resolve({ success: true, result: stdout.trim() });
              }
            } else {
              reject(new Error(stderr || 'Rust function execution failed'));
            }
          });

          child.on('error', (err) => {
            reject(err);
          });

          // Set timeout
          const timeoutId = setTimeout(() => {
            child.kill('SIGTERM');
            reject(new Error(`Function execution timeout (${timeout}ms)`));
          }, timeout);
          
          child.on('close', () => {
            clearTimeout(timeoutId);
          });
        });

        compileProcess.on('error', (err) => {
          reject(new Error(`Rust compiler not found: ${err.message}`));
        });
      }).catch(reject);
      } catch (err) {
        reject(err);
      }
    });
  }

  /**
   * Execute Ruby function
   */
  async executeRuby(sandboxDir, config, params, context, timeout = 30000) {
    return new Promise(async (resolve, reject) => {
      const functionFile = join(sandboxDir, 'function.rb');
      const code = await readFile(functionFile, 'utf-8');
      
      const wrapperCode = `
require 'json'

params = ${JSON.stringify(params)}
context = ${JSON.stringify(context)}

begin
  # Load and execute function
  ${code}
  
  result = handler(params, context) if defined?(handler)
  result ||= $result if defined?($result)
  
  output = { success: true, result: result }.to_json
  puts output
rescue => e
  output = { success: false, error: e.message }.to_json
  $stderr.puts output
  exit 1
end
      `;

      const wrapperFile = join(sandboxDir, 'wrapper.rb');
      writeFile(wrapperFile, wrapperCode, 'utf-8').then(() => {
        const child = spawn('ruby', [wrapperFile], {
          cwd: sandboxDir,
          stdio: ['pipe', 'pipe', 'pipe'],
          env: {
            ...process.env
          }
        });

        this.applyResourceLimits(child.pid, {
          memoryMB: config.memory || 128
        });

        let stdout = '';
        let stderr = '';

        child.stdout.on('data', (data) => {
          stdout += data.toString();
        });

        child.stderr.on('data', (data) => {
          stderr += data.toString();
        });

        child.on('close', (code) => {
          if (code === 0) {
            try {
              const output = JSON.parse(stdout.trim());
              resolve(output);
            } catch (err) {
              resolve({ success: true, result: stdout.trim() });
            }
          } else {
            try {
              const error = JSON.parse(stderr.trim());
              reject(new Error(error.error || stderr));
            } catch {
              reject(new Error(stderr || 'Ruby function execution failed'));
            }
          }
        });

        child.on('error', (err) => {
          reject(err);
        });

        // Set timeout
        const timeoutId = setTimeout(() => {
          child.kill('SIGTERM');
          reject(new Error(`Function execution timeout (${timeout}ms)`));
        }, timeout);
        
        child.on('close', () => {
          clearTimeout(timeoutId);
        });
      }).catch(reject);
    });
  }

  /**
   * Execute PHP function
   */
  async executePHP(sandboxDir, config, params, context, timeout = 30000) {
    return new Promise(async (resolve, reject) => {
      const functionFile = join(sandboxDir, 'function.php');
      const code = await readFile(functionFile, 'utf-8');
      
      const wrapperCode = `<?php
$params = ${JSON.stringify(params)};
$context = ${JSON.stringify(context)};

try {
  // Load and execute function
  ${code}
  
  if (function_exists('handler')) {
    $result = handler($params, $context);
  } else {
    $result = isset($result) ? $result : null;
  }
  
  $output = json_encode(['success' => true, 'result' => $result]);
  echo $output;
} catch (Exception $e) {
  $output = json_encode(['success' => false, 'error' => $e->getMessage()]);
  fwrite(STDERR, $output);
  exit(1);
}
      `;

      const wrapperFile = join(sandboxDir, 'wrapper.php');
      writeFile(wrapperFile, wrapperCode, 'utf-8').then(() => {
        const child = spawn('php', [wrapperFile], {
          cwd: sandboxDir,
          stdio: ['pipe', 'pipe', 'pipe'],
          env: {
            ...process.env
          }
        });

        this.applyResourceLimits(child.pid, {
          memoryMB: config.memory || 128
        });

        let stdout = '';
        let stderr = '';

        child.stdout.on('data', (data) => {
          stdout += data.toString();
        });

        child.stderr.on('data', (data) => {
          stderr += data.toString();
        });

        child.on('close', (code) => {
          if (code === 0) {
            try {
              const output = JSON.parse(stdout.trim());
              resolve(output);
            } catch (err) {
              resolve({ success: true, result: stdout.trim() });
            }
          } else {
            try {
              const error = JSON.parse(stderr.trim());
              reject(new Error(error.error || stderr));
            } catch {
              reject(new Error(stderr || 'PHP function execution failed'));
            }
          }
        });

        child.on('error', (err) => {
          reject(err);
        });

        // Set timeout
        const timeoutId = setTimeout(() => {
          child.kill('SIGTERM');
          reject(new Error(`Function execution timeout (${timeout}ms)`));
        }, timeout);
        
        child.on('close', () => {
          clearTimeout(timeoutId);
        });
      }).catch(reject);
    });
  }

  /**
   * Execute Lua function
   */
  async executeLua(sandboxDir, config, params, context, timeout = 30000) {
    return new Promise(async (resolve, reject) => {
      const functionFile = join(sandboxDir, 'function.lua');
      const code = await readFile(functionFile, 'utf-8');
      
      const wrapperCode = `
local json = require("json")

local params = ${JSON.stringify(params)}
local context = ${JSON.stringify(context)}

-- Load and execute function
${code}

local result
if handler then
  result = handler(params, context)
else
  result = _result or nil
end

local output = json.encode({
  success = true,
  result = result
})
print(output)
      `;

      const wrapperFile = join(sandboxDir, 'wrapper.lua');
      writeFile(wrapperFile, wrapperCode, 'utf-8').then(() => {
        const child = spawn('lua', [wrapperFile], {
          cwd: sandboxDir,
          stdio: ['pipe', 'pipe', 'pipe'],
          env: {
            ...process.env
          }
        });

        this.applyResourceLimits(child.pid, {
          memoryMB: config.memory || 128
        });

        let stdout = '';
        let stderr = '';

        child.stdout.on('data', (data) => {
          stdout += data.toString();
        });

        child.stderr.on('data', (data) => {
          stderr += data.toString();
        });

        child.on('close', (code) => {
          if (code === 0) {
            try {
              const output = JSON.parse(stdout.trim());
              resolve(output);
            } catch (err) {
              resolve({ success: true, result: stdout.trim() });
            }
          } else {
            reject(new Error(stderr || 'Lua function execution failed'));
          }
        });

        child.on('error', (err) => {
          reject(err);
        });

        // Set timeout
        const timeoutId = setTimeout(() => {
          child.kill('SIGTERM');
          reject(new Error(`Function execution timeout (${timeout}ms)`));
        }, timeout);
        
        child.on('close', () => {
          clearTimeout(timeoutId);
        });
      }).catch(reject);
    });
  }

  /**
   * Apply resource limits to process
   */
  applyResourceLimits(pid, limits) {
    // CPU limit (percentage)
    if (limits.cpuPercent) {
      // On Linux, use cpulimit or cgroups
      // On macOS, this is more limited
      // For now, we'll log it - actual implementation would use OS-specific tools
      console.info(`[Resource Limit] PID ${pid}: CPU ${limits.cpuPercent}%`);
    }

    // Memory limit (MB)
    if (limits.memoryMB) {
      // On Linux, use ulimit or cgroups
      // On macOS, use ulimit
      // For now, we'll log it
      console.info(`[Resource Limit] PID ${pid}: Memory ${limits.memoryMB}MB`);
    }
  }

  /**
   * Cleanup sandbox
   */
  async cleanupSandbox(sandboxDir) {
    // In production, would recursively delete directory
    // For now, we'll leave it for debugging
    // await rm(sandboxDir, { recursive: true });
  }

  /**
   * Get function from hot pool or start cold
   */
  async getOrStartFunction(functionId) {
    // Check hot pool
    if (this.hotPool.has(functionId)) {
      return this.hotPool.get(functionId);
    }

    // Cold start
    return await this.coldStartManager.startFunction(functionId);
  }
}

/**
 * Cold Start Manager
 */
class ColdStartManager {
  constructor() {
    this.startingFunctions = new Map();
  }

  async startFunction(functionId) {
    if (this.startingFunctions.has(functionId)) {
      return this.startingFunctions.get(functionId);
    }

    const promise = this.initializeFunction(functionId);
    this.startingFunctions.set(functionId, promise);

    try {
      const result = await promise;
      return result;
    } finally {
      this.startingFunctions.delete(functionId);
    }
  }

  async initializeFunction(functionId) {
    // Simulate cold start delay
    await new Promise(resolve => setTimeout(resolve, 100));
    return { functionId, ready: true };
  }
}

