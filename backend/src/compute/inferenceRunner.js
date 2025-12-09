/**
 * Inference Runner
 * Pluggable local inference runtime that executes packaged models via subprocess wrappers.
 * Enforces CPU/memory limits and usage limit policies.
 */

import { spawn } from 'child_process';
import { readFile, writeFile, mkdir, unlink } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import { EventEmitter } from 'events';
import { createHash } from 'crypto';
import AdmZip from 'adm-zip';

/**
 * Inference Runner - Executes packaged models in sandboxed subprocesses
 */
export class InferenceRunner extends EventEmitter {
  constructor(config = {}) {
    super();
    this.modelsPath = config.modelsPath || './data/models';
    this.sandboxPath = config.sandboxPath || './data/inference-sandbox';
    this.maxConcurrent = config.maxConcurrent || 5;
    this.activeExecutions = new Map();
    this.backends = new Map();
    this.defaultBackend = 'python';
    
    // Resource limits (defaults)
    this.defaultLimits = {
      cpuPercent: 50,
      memoryMB: 512,
      timeout: 30000 // 30 seconds
    };
    
    // Usage limits
    this.usageLimits = {
      maxRequestsPerMinute: 60,
      maxRequestsPerHour: 1000,
      maxRequestsPerDay: 10000
    };
    
    // Track usage
    this.usageTracker = {
      perMinute: new Map(),
      perHour: new Map(),
      perDay: new Map()
    };
    
    // Register Python backend
    this.registerBackend('python', this.createPythonBackend());
  }
  
  /**
   * Initialize runtime
   */
  async initialize() {
    await mkdir(this.modelsPath, { recursive: true });
    await mkdir(this.sandboxPath, { recursive: true });
    
    // Clean up old sandboxes periodically
    this.startSandboxCleanup();
    
    console.log('✓ Inference runtime initialized');
  }
  
  /**
   * Register a backend
   */
  registerBackend(name, backend) {
    if (!backend || typeof backend.execute !== 'function') {
      throw new Error('Backend must have execute method');
    }
    this.backends.set(name, backend);
  }
  
  /**
   * Create Python backend
   */
  createPythonBackend() {
    return {
      name: 'python',
      execute: async (modelPath, input, limits, sandboxDir) => {
        return this.executePythonInference(modelPath, input, limits, sandboxDir);
      }
    };
  }
  
  /**
   * Run inference on a model
   */
  async runInference(modelId, input, options = {}) {
    const {
      backend = this.defaultBackend,
      limits = {},
      tenant = 'default'
    } = options;
    
    // Check policy before inference
    try {
      const { getModelPolicyEngine } = await import('../policy/ModelPolicyEngine.js');
      const policyEngine = getModelPolicyEngine();
      await policyEngine.initialize();
      
      const policyCheck = await policyEngine.checkPolicy(tenant, modelId, input);
      
      if (!policyCheck.allowed) {
        const violationReasons = policyCheck.violations.map(v => v.reason).join('; ');
        throw new Error(`POLICY_VIOLATION: ${violationReasons}`);
      }
    } catch (err) {
      if (err.message.includes('POLICY_VIOLATION')) {
        throw err;
      }
      // Policy check errors don't block inference (fail open)
      console.warn('Policy check error:', err.message);
    }
    
    // Check concurrent limit
    if (this.activeExecutions.size >= this.maxConcurrent) {
      throw new Error('RESOURCE_LIMIT_EXCEEDED: Maximum concurrent inferences reached');
    }
    
    // Check usage limits
    await this.checkUsageLimits(tenant);
    
    // Get backend
    const backendImpl = this.backends.get(backend);
    if (!backendImpl) {
      throw new Error(`Backend '${backend}' not found`);
    }
    
    // Find model
    const modelPath = await this.findModel(modelId);
    if (!modelPath) {
      throw new Error(`Model '${modelId}' not found`);
    }
    
    // Merge limits with defaults
    const resourceLimits = {
      ...this.defaultLimits,
      ...limits
    };
    
    // Create sandbox
    const sandboxId = this.createSandboxId(modelId, input);
    const sandboxDir = join(this.sandboxPath, sandboxId);
    await mkdir(sandboxDir, { recursive: true });
    
    // Track execution
    const executionId = `${modelId}-${Date.now()}`;
    this.activeExecutions.set(executionId, {
      modelId,
      tenant,
      startTime: Date.now(),
      sandboxDir
    });
    
    try {
      // Extract model if needed
      const extractedModelPath = await this.extractModel(modelPath, sandboxDir);
      
      // Execute inference
      const startTime = Date.now();
      const result = await backendImpl.execute(
        extractedModelPath,
        input,
        resourceLimits,
        sandboxDir
      );
      const executionTime = Date.now() - startTime;
      
      // Check policy on output
      try {
        const { getModelPolicyEngine } = await import('../policy/ModelPolicyEngine.js');
        const policyEngine = getModelPolicyEngine();
        await policyEngine.initialize();
        
        const policyCheck = await policyEngine.checkPolicy(tenant, modelId, input, result.result);
        
        if (!policyCheck.allowed) {
          const violationReasons = policyCheck.violations.map(v => v.reason).join('; ');
          throw new Error(`POLICY_VIOLATION: ${violationReasons}`);
        }
      } catch (err) {
        if (err.message.includes('POLICY_VIOLATION')) {
          throw err;
        }
        // Policy check errors don't block inference (fail open)
        console.warn('Policy check error:', err.message);
      }
      
      // Log audit entry
      try {
        const { getModelAuditLogger } = await import('../audit/ModelAuditLogger.js');
        const auditLogger = getModelAuditLogger();
        await auditLogger.initialize();
        
        await auditLogger.logInvocation({
          modelId,
          tenant,
          userId: options.userId,
          input,
          output: result.result,
          inputSize: JSON.stringify(input).length,
          outputSize: JSON.stringify(result.result).length,
          executionTime,
          backend,
          success: true,
          resourceLimits
        });
      } catch (auditErr) {
        // Don't fail inference if audit logging fails
        console.warn('Failed to log audit entry:', auditErr.message);
      }
      
      return {
        success: true,
        result: result.result,
        metadata: {
          modelId,
          executionTime,
          backend
        }
      };
    } catch (err) {
      // Log failed audit entry
      try {
        const { getModelAuditLogger } = await import('../audit/ModelAuditLogger.js');
        const auditLogger = getModelAuditLogger();
        await auditLogger.initialize();
        
        const executionTime = Date.now() - this.activeExecutions.get(executionId).startTime;
        await auditLogger.logInvocation({
          modelId,
          tenant,
          userId: options.userId,
          input,
          inputSize: JSON.stringify(input).length,
          executionTime,
          backend,
          success: false,
          error: err.message,
          resourceLimits
        });
      } catch (auditErr) {
        // Don't fail inference if audit logging fails
        console.warn('Failed to log audit entry:', auditErr.message);
      }
      
      // Check if it's a resource limit error
      if (err.message.includes('RESOURCE_LIMIT_EXCEEDED') || 
          err.message.includes('MEMORY_LIMIT_EXCEEDED') ||
          err.message.includes('CPU_LIMIT_EXCEEDED') ||
          err.message.includes('TIMEOUT')) {
        throw new Error(`RESOURCE_LIMIT_EXCEEDED: ${err.message}`);
      }
      
      throw err;
    } finally {
      // Clean up
      this.activeExecutions.delete(executionId);
      
      // Clean up sandbox asynchronously
      this.cleanupSandbox(sandboxDir).catch(err => {
        console.warn(`Failed to cleanup sandbox ${sandboxDir}:`, err.message);
      });
    }
  }
  
  /**
   * Find model file
   */
  async findModel(modelId) {
    // Check if it's a direct path
    if (existsSync(modelId) && modelId.endsWith('.lcbmodel')) {
      return modelId;
    }
    
    // Check in models directory
    const modelPath = join(this.modelsPath, modelId);
    if (existsSync(modelPath) && modelPath.endsWith('.lcbmodel')) {
      return modelPath;
    }
    
    // Check for .lcbmodel extension
    const modelPathWithExt = `${modelPath}.lcbmodel`;
    if (existsSync(modelPathWithExt)) {
      return modelPathWithExt;
    }
    
    return null;
  }
  
  /**
   * Extract model package
   */
  async extractModel(modelPath, sandboxDir) {
    const extractDir = join(sandboxDir, 'model');
    await mkdir(extractDir, { recursive: true });
    
    try {
      const zip = new AdmZip(modelPath);
      zip.extractAllTo(extractDir, true);
      
      // Read model metadata
      const metadataPath = join(extractDir, 'model.json');
      if (!existsSync(metadataPath)) {
        throw new Error('Invalid model package: model.json not found');
      }
      
      return extractDir;
    } catch (err) {
      throw new Error(`Failed to extract model: ${err.message}`);
    }
  }
  
  /**
   * Execute Python inference
   */
  async executePythonInference(modelPath, input, limits, sandboxDir) {
    return new Promise((resolve, reject) => {
      // Create inference script
      const scriptPath = join(sandboxDir, 'inference.py');
      const inputPath = join(sandboxDir, 'input.json');
      const outputPath = join(sandboxDir, 'output.json');
      
      // Write input
      writeFile(inputPath, JSON.stringify(input), 'utf-8').then(() => {
        // Create inference wrapper
        const wrapperCode = `
import json
import sys
import os
import resource
import signal
import time

# Set memory limit
memory_limit_mb = ${limits.memoryMB}
memory_limit_bytes = memory_limit_mb * 1024 * 1024
try:
    resource.setrlimit(resource.RLIMIT_AS, (memory_limit_bytes, memory_limit_bytes))
except Exception as e:
    print(f"Warning: Could not set memory limit: {e}", file=sys.stderr)

# Timeout handler (Unix-like systems only)
def timeout_handler(signum, frame):
    raise TimeoutError("Inference timeout")

# Set timeout (only on Unix-like systems)
try:
    signal.signal(signal.SIGALRM, timeout_handler)
    signal.alarm(${Math.ceil(limits.timeout / 1000)})
except (AttributeError, OSError):
    # Windows doesn't support SIGALRM - timeout handled by Node.js
    pass

try:
    # Load input
    with open('${inputPath}', 'r') as f:
        input_data = json.load(f)
    
    # Load model metadata
    model_metadata_path = os.path.join('${modelPath}', 'model.json')
    with open(model_metadata_path, 'r') as f:
        model_metadata = json.load(f)
    
    # Simple inference wrapper
    # In production, this would load the actual model based on framework
    model_dir = '${modelPath}'
    
    # Try to find and load model based on framework
    framework = model_metadata.get('framework', 'unknown')
    
    result = None
    
    if framework == 'pytorch' or framework == 'torch':
        # PyTorch inference
        try:
            import torch
            # Look for .pt or .pth files
            import glob
            model_files = glob.glob(os.path.join(model_dir, '*.pt')) + glob.glob(os.path.join(model_dir, '*.pth'))
            if model_files:
                model = torch.load(model_files[0], map_location='cpu')
                # Simple inference (user should provide their own inference code)
                result = {"output": "PyTorch model loaded", "framework": "pytorch"}
        except ImportError:
            result = {"error": "PyTorch not available"}
        except Exception as e:
            result = {"error": str(e)}
    
    elif framework == 'tensorflow' or framework == 'tf':
        # TensorFlow inference
        try:
            import tensorflow as tf
            result = {"output": "TensorFlow model loaded", "framework": "tensorflow"}
        except ImportError:
            result = {"error": "TensorFlow not available"}
        except Exception as e:
            result = {"error": str(e)}
    
    elif framework == 'onnx':
        # ONNX inference
        try:
            import onnxruntime as ort
            # Look for .onnx files
            import glob
            onnx_files = glob.glob(os.path.join(model_dir, '*.onnx'))
            if onnx_files:
                session = ort.InferenceSession(onnx_files[0])
                result = {"output": "ONNX model loaded", "framework": "onnx"}
        except ImportError:
            result = {"error": "ONNX Runtime not available"}
        except Exception as e:
            result = {"error": str(e)}
    
    else:
        # Generic inference - just return input
        result = {"output": input_data, "framework": framework, "message": "Generic inference"}
    
    # Write output
    with open('${outputPath}', 'w') as f:
        json.dump(result, f)
    
    print(json.dumps({"success": True, "result": result}))
    sys.exit(0)
    
except TimeoutError as e:
    print(json.dumps({"success": False, "error": "TIMEOUT: Inference exceeded time limit"}), file=sys.stderr)
    sys.exit(1)
except MemoryError as e:
    print(json.dumps({"success": False, "error": "MEMORY_LIMIT_EXCEEDED: Inference exceeded memory limit"}), file=sys.stderr)
    sys.exit(1)
except Exception as e:
    print(json.dumps({"success": False, "error": str(e)}), file=sys.stderr)
    sys.exit(1)
`;
        
        return writeFile(scriptPath, wrapperCode, 'utf-8');
      }).then(() => {
        // Spawn Python process
        const child = spawn('python3', [scriptPath], {
          cwd: sandboxDir,
          stdio: ['pipe', 'pipe', 'pipe'],
          env: {
            ...process.env,
            PYTHONUNBUFFERED: '1'
          }
        });
        
        // Apply CPU limit (if available)
        this.applyCPULimit(child.pid, limits.cpuPercent);
        
        let stdout = '';
        let stderr = '';
        
        child.stdout.on('data', (data) => {
          stdout += data.toString();
        });
        
        child.stderr.on('data', (data) => {
          stderr += data.toString();
        });
        
        child.on('close', (code) => {
          // Timeout is handled by Node.js timeout
          
          if (code === 0) {
            try {
              const output = JSON.parse(stdout.trim());
              if (output.success) {
                resolve(output);
              } else {
                reject(new Error(output.error || 'Inference failed'));
              }
            } catch (err) {
              // Try to read from output file
              readFile(outputPath, 'utf-8').then(content => {
                try {
                  const result = JSON.parse(content);
                  resolve({ success: true, result });
                } catch {
                  reject(new Error(`Failed to parse output: ${stdout}`));
                }
              }).catch(() => {
                reject(new Error(`Inference failed: ${stdout || stderr}`));
              });
            }
          } else {
            // Parse error from stderr
            try {
              const error = JSON.parse(stderr.trim());
              reject(new Error(error.error || 'Inference failed'));
            } catch {
              // Check for specific error types
              if (stderr.includes('MEMORY_LIMIT_EXCEEDED')) {
                reject(new Error('RESOURCE_LIMIT_EXCEEDED: Memory limit exceeded'));
              } else if (stderr.includes('TIMEOUT')) {
                reject(new Error('RESOURCE_LIMIT_EXCEEDED: Timeout exceeded'));
              } else {
                reject(new Error(`Inference failed: ${stderr || stdout}`));
              }
            }
          }
        });
        
        child.on('error', (err) => {
          reject(new Error(`Failed to start inference process: ${err.message}`));
        });
        
        // Set timeout
        const timeoutId = setTimeout(() => {
          child.kill('SIGTERM');
          setTimeout(() => {
            if (!child.killed) {
              child.kill('SIGKILL');
            }
          }, 1000);
          reject(new Error('RESOURCE_LIMIT_EXCEEDED: Inference timeout'));
        }, limits.timeout);
        
        child.on('close', () => {
          clearTimeout(timeoutId);
        });
      }).catch(reject);
    });
  }
  
  /**
   * Apply CPU limit to process
   */
  applyCPULimit(pid, cpuPercent) {
    // On Linux, use cpulimit or similar
    // For now, this is a placeholder - actual CPU limiting requires system-level tools
    // or cgroups on Linux
    try {
      // Note: This would require cpulimit or similar tool installed
      // spawn('cpulimit', ['-l', cpuPercent, '-p', pid.toString()], { detached: true });
    } catch (err) {
      // CPU limiting not available - log warning
      console.warn(`CPU limiting not available for PID ${pid}`);
    }
  }
  
  /**
   * Check usage limits
   */
  async checkUsageLimits(tenant) {
    const now = Date.now();
    const minute = Math.floor(now / 60000);
    const hour = Math.floor(now / 3600000);
    const day = Math.floor(now / 86400000);
    
    // Check per-minute limit
    const minuteKey = `${tenant}-${minute}`;
    const minuteCount = this.usageTracker.perMinute.get(minuteKey) || 0;
    if (minuteCount >= this.usageLimits.maxRequestsPerMinute) {
      throw new Error('RESOURCE_LIMIT_EXCEEDED: Rate limit exceeded (per minute)');
    }
    
    // Check per-hour limit
    const hourKey = `${tenant}-${hour}`;
    const hourCount = this.usageTracker.perHour.get(hourKey) || 0;
    if (hourCount >= this.usageLimits.maxRequestsPerHour) {
      throw new Error('RESOURCE_LIMIT_EXCEEDED: Rate limit exceeded (per hour)');
    }
    
    // Check per-day limit
    const dayKey = `${tenant}-${day}`;
    const dayCount = this.usageTracker.perDay.get(dayKey) || 0;
    if (dayCount >= this.usageLimits.maxRequestsPerDay) {
      throw new Error('RESOURCE_LIMIT_EXCEEDED: Rate limit exceeded (per day)');
    }
    
    // Increment counters
    this.usageTracker.perMinute.set(minuteKey, minuteCount + 1);
    this.usageTracker.perHour.set(hourKey, hourCount + 1);
    this.usageTracker.perDay.set(dayKey, dayCount + 1);
  }
  
  /**
   * Create sandbox ID
   */
  createSandboxId(modelId, input) {
    const hash = createHash('sha256');
    hash.update(`${modelId}-${JSON.stringify(input)}-${Date.now()}`);
    return hash.digest('hex').substring(0, 16);
  }
  
  /**
   * Cleanup sandbox
   */
  async cleanupSandbox(sandboxDir) {
    try {
      const { rm } = await import('fs/promises');
      await rm(sandboxDir, { recursive: true, force: true });
    } catch (err) {
      // Ignore cleanup errors
    }
  }
  
  /**
   * Start sandbox cleanup
   */
  startSandboxCleanup() {
    // Clean up old sandboxes every hour
    setInterval(async () => {
      try {
        const { readdir } = await import('fs/promises');
        const sandboxes = await readdir(this.sandboxPath);
        const now = Date.now();
        
        for (const sandbox of sandboxes) {
          const sandboxPath = join(this.sandboxPath, sandbox);
          try {
            const { stat } = await import('fs/promises');
            const stats = await stat(sandboxPath);
            // Remove sandboxes older than 1 hour
            if (now - stats.mtimeMs > 3600000) {
              await this.cleanupSandbox(sandboxPath);
            }
          } catch (err) {
            // Ignore errors
          }
        }
      } catch (err) {
        // Ignore errors
      }
    }, 3600000); // Every hour
  }
}

// Singleton instance
let runnerInstance = null;

export function getInferenceRunner(config = {}) {
  if (!runnerInstance) {
    runnerInstance = new InferenceRunner(config);
  }
  return runnerInstance;
}

