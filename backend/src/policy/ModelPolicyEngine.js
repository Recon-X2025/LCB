/**
 * Model Policy Engine
 * Deterministic rule engine to block certain model inputs/outputs per tenant policy
 */

import { readFile, writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import { getStorageManager } from '../core/storage/StorageManager.js';
import { getModelAuditLogger } from '../audit/ModelAuditLogger.js';

/**
 * Model Policy Engine
 * Evaluates policies against model inputs and outputs
 */
export class ModelPolicyEngine {
  constructor(config = {}) {
    this.policiesPath = config.policiesPath || './data/policies/models';
    this.storageManager = getStorageManager();
    this.policies = new Map(); // tenant -> policy rules
  }
  
  /**
   * Initialize policy engine
   */
  async initialize() {
    await mkdir(this.policiesPath, { recursive: true });
    await this.storageManager.initialize();
    await this.loadPolicies();
    console.log('✓ Model policy engine initialized');
  }
  
  /**
   * Load policies from storage
   */
  async loadPolicies() {
    try {
      const policies = await this.storageManager.list('model-policy:');
      for (const key of policies) {
        const policy = await this.storageManager.get(key);
        if (policy) {
          const tenant = key.replace('model-policy:', '');
          this.policies.set(tenant, policy);
        }
      }
    } catch (err) {
      console.warn('Failed to load policies:', err.message);
    }
  }
  
  /**
   * Set policy for tenant
   */
  async setPolicy(tenant, policy) {
    // Validate policy structure
    this.validatePolicy(policy);
    
    // Store policy
    await this.storageManager.put(`model-policy:${tenant}`, policy);
    this.policies.set(tenant, policy);
    
    // Also save to file for backup
    const policyFile = join(this.policiesPath, `${tenant}.json`);
    await writeFile(policyFile, JSON.stringify(policy, null, 2), 'utf-8');
  }
  
  /**
   * Get policy for tenant
   */
  async getPolicy(tenant) {
    if (this.policies.has(tenant)) {
      return this.policies.get(tenant);
    }
    
    // Try to load from storage
    const policy = await this.storageManager.get(`model-policy:${tenant}`);
    if (policy) {
      this.policies.set(tenant, policy);
      return policy;
    }
    
    return null;
  }
  
  /**
   * Delete policy for tenant
   */
  async deletePolicy(tenant) {
    await this.storageManager.delete(`model-policy:${tenant}`);
    this.policies.delete(tenant);
    
    // Delete file
    const policyFile = join(this.policiesPath, `${tenant}.json`);
    if (existsSync(policyFile)) {
      const { unlink } = await import('fs/promises');
      await unlink(policyFile);
    }
  }
  
  /**
   * Validate policy structure
   */
  validatePolicy(policy) {
    if (!policy || typeof policy !== 'object') {
      throw new Error('Policy must be an object');
    }
    
    if (!policy.rules || !Array.isArray(policy.rules)) {
      throw new Error('Policy must have a rules array');
    }
    
    for (const rule of policy.rules) {
      if (!rule.id || typeof rule.id !== 'string') {
        throw new Error('Rule must have an id string');
      }
      
      if (!rule.type || !['input', 'output', 'model'].includes(rule.type)) {
        throw new Error('Rule type must be "input", "output", or "model"');
      }
      
      if (!rule.condition || typeof rule.condition !== 'object') {
        throw new Error('Rule must have a condition object');
      }
      
      if (!rule.action || !['allow', 'block', 'log'].includes(rule.action)) {
        throw new Error('Rule action must be "allow", "block", or "log"');
      }
    }
  }
  
  /**
   * Check policy for model invocation
   */
  async checkPolicy(tenant, modelId, input, output = null) {
    const policy = await this.getPolicy(tenant);
    
    // No policy = allow
    if (!policy || !policy.rules || policy.rules.length === 0) {
      return { allowed: true, violations: [] };
    }
    
    const violations = [];
    let blocked = false;
    
    // Evaluate each rule
    for (const rule of policy.rules) {
      const result = this.evaluateRule(rule, modelId, input, output);
      
      if (result.violated) {
        violations.push({
          ruleId: rule.id,
          ruleName: rule.name || rule.id,
          type: rule.type,
          condition: rule.condition,
          action: rule.action,
          reason: result.reason
        });
        
        // Block action stops evaluation
        if (rule.action === 'block') {
          blocked = true;
          break;
        }
      }
    }
    
    // Log violations
    if (violations.length > 0) {
      await this.logViolations(tenant, modelId, input, output, violations);
    }
    
    return {
      allowed: !blocked,
      violations,
      blocked
    };
  }
  
  /**
   * Evaluate a single rule
   */
  evaluateRule(rule, modelId, input, output) {
    const { type, condition } = rule;
    
    try {
      switch (type) {
        case 'input':
          return this.evaluateInputRule(condition, input);
        case 'output':
          if (!output) {
            return { violated: false }; // Can't evaluate output before inference
          }
          return this.evaluateOutputRule(condition, output);
        case 'model':
          return this.evaluateModelRule(condition, modelId);
        default:
          return { violated: false };
      }
    } catch (err) {
      // Rule evaluation error = no violation (fail open for safety)
      console.warn(`Rule evaluation error for rule ${rule.id}:`, err.message);
      return { violated: false };
    }
  }
  
  /**
   * Evaluate input rule
   */
  evaluateInputRule(condition, input) {
    // Check size limits
    if (condition.maxSize) {
      const inputSize = JSON.stringify(input).length;
      if (inputSize > condition.maxSize) {
        return {
          violated: true,
          reason: `Input size ${inputSize} exceeds maximum ${condition.maxSize}`
        };
      }
    }
    
    // Check for forbidden keys
    if (condition.forbiddenKeys && Array.isArray(condition.forbiddenKeys)) {
      for (const key of condition.forbiddenKeys) {
        if (this.hasKey(input, key)) {
          return {
            violated: true,
            reason: `Input contains forbidden key: ${key}`
          };
        }
      }
    }
    
    // Check for required keys
    if (condition.requiredKeys && Array.isArray(condition.requiredKeys)) {
      for (const key of condition.requiredKeys) {
        if (!this.hasKey(input, key)) {
          return {
            violated: true,
            reason: `Input missing required key: ${key}`
          };
        }
      }
    }
    
    // Check value constraints
    if (condition.valueConstraints) {
      for (const constraint of condition.valueConstraints) {
        const result = this.checkValueConstraint(input, constraint);
        if (result.violated) {
          return result;
        }
      }
    }
    
    // Check regex patterns
    if (condition.patterns && Array.isArray(condition.patterns)) {
      for (const pattern of condition.patterns) {
        const result = this.checkPattern(input, pattern);
        if (result.violated) {
          return result;
        }
      }
    }
    
    return { violated: false };
  }
  
  /**
   * Evaluate output rule
   */
  evaluateOutputRule(condition, output) {
    // Check size limits
    if (condition.maxSize) {
      const outputSize = JSON.stringify(output).length;
      if (outputSize > condition.maxSize) {
        return {
          violated: true,
          reason: `Output size ${outputSize} exceeds maximum ${condition.maxSize}`
        };
      }
    }
    
    // Check for forbidden keys
    if (condition.forbiddenKeys && Array.isArray(condition.forbiddenKeys)) {
      for (const key of condition.forbiddenKeys) {
        if (this.hasKey(output, key)) {
          return {
            violated: true,
            reason: `Output contains forbidden key: ${key}`
          };
        }
      }
    }
    
    // Check value constraints
    if (condition.valueConstraints) {
      for (const constraint of condition.valueConstraints) {
        const result = this.checkValueConstraint(output, constraint);
        if (result.violated) {
          return result;
        }
      }
    }
    
    // Check regex patterns
    if (condition.patterns && Array.isArray(condition.patterns)) {
      for (const pattern of condition.patterns) {
        const result = this.checkPattern(output, pattern);
        if (result.violated) {
          return result;
        }
      }
    }
    
    return { violated: false };
  }
  
  /**
   * Evaluate model rule
   */
  evaluateModelRule(condition, modelId) {
    // Check allowed models
    if (condition.allowedModels && Array.isArray(condition.allowedModels)) {
      if (!condition.allowedModels.includes(modelId)) {
        return {
          violated: true,
          reason: `Model ${modelId} is not in allowed models list`
        };
      }
    }
    
    // Check blocked models
    if (condition.blockedModels && Array.isArray(condition.blockedModels)) {
      if (condition.blockedModels.includes(modelId)) {
        return {
          violated: true,
          reason: `Model ${modelId} is in blocked models list`
        };
      }
    }
    
    // Check model ID pattern
    if (condition.modelIdPattern) {
      const regex = new RegExp(condition.modelIdPattern);
      if (!regex.test(modelId)) {
        return {
          violated: true,
          reason: `Model ID ${modelId} does not match required pattern`
        };
      }
    }
    
    return { violated: false };
  }
  
  /**
   * Check if object has key (supports nested keys with dot notation)
   */
  hasKey(obj, key) {
    if (key.includes('.')) {
      const parts = key.split('.');
      let current = obj;
      for (const part of parts) {
        if (current && typeof current === 'object' && part in current) {
          current = current[part];
        } else {
          return false;
        }
      }
      return true;
    }
    return obj && typeof obj === 'object' && key in obj;
  }
  
  /**
   * Check value constraint
   */
  checkValueConstraint(data, constraint) {
    const { path, operator, value } = constraint;
    
    // Get value at path
    const dataValue = this.getValueAtPath(data, path);
    if (dataValue === undefined) {
      return { violated: false }; // Path doesn't exist = no violation
    }
    
    // Apply operator
    switch (operator) {
      case 'equals':
        if (dataValue !== value) {
          return {
            violated: true,
            reason: `Value at ${path} (${dataValue}) does not equal ${value}`
          };
        }
        break;
      case 'notEquals':
        if (dataValue === value) {
          return {
            violated: true,
            reason: `Value at ${path} (${dataValue}) equals forbidden value ${value}`
          };
        }
        break;
      case 'greaterThan':
        if (dataValue <= value) {
          return {
            violated: true,
            reason: `Value at ${path} (${dataValue}) is not greater than ${value}`
          };
        }
        break;
      case 'lessThan':
        if (dataValue >= value) {
          return {
            violated: true,
            reason: `Value at ${path} (${dataValue}) is not less than ${value}`
          };
        }
        break;
      case 'contains':
        if (typeof dataValue === 'string' && !dataValue.includes(value)) {
          return {
            violated: true,
            reason: `Value at ${path} does not contain ${value}`
          };
        }
        break;
      case 'notContains':
        if (typeof dataValue === 'string' && dataValue.includes(value)) {
          return {
            violated: true,
            reason: `Value at ${path} contains forbidden value ${value}`
          };
        }
        break;
      case 'in':
        if (!Array.isArray(value) || !value.includes(dataValue)) {
          return {
            violated: true,
            reason: `Value at ${path} (${dataValue}) is not in allowed list`
          };
        }
        break;
      case 'notIn':
        if (Array.isArray(value) && value.includes(dataValue)) {
          return {
            violated: true,
            reason: `Value at ${path} (${dataValue}) is in forbidden list`
          };
        }
        break;
    }
    
    return { violated: false };
  }
  
  /**
   * Get value at path (supports dot notation)
   */
  getValueAtPath(obj, path) {
    if (!path || path === '') return obj;
    
    const parts = path.split('.');
    let current = obj;
    
    for (const part of parts) {
      if (current && typeof current === 'object' && part in current) {
        current = current[part];
      } else {
        return undefined;
      }
    }
    
    return current;
  }
  
  /**
   * Check regex pattern
   */
  checkPattern(data, pattern) {
    const { path, regex, flags = '' } = pattern;
    
    const value = this.getValueAtPath(data, path);
    if (value === undefined || typeof value !== 'string') {
      return { violated: false };
    }
    
    const regexObj = new RegExp(regex, flags);
    if (!regexObj.test(value)) {
      return {
        violated: true,
        reason: `Value at ${path} does not match pattern ${regex}`
      };
    }
    
    return { violated: false };
  }
  
  /**
   * Log policy violations
   */
  async logViolations(tenant, modelId, input, output, violations) {
    try {
      const auditLogger = getModelAuditLogger();
      await auditLogger.initialize();
      
      // Log each violation
      for (const violation of violations) {
        await auditLogger.logInvocation({
          modelId,
          tenant,
          userId: 'system',
          input: { _policyViolation: true },
          output: { _policyViolation: true },
          inputSize: JSON.stringify(input).length,
          outputSize: output ? JSON.stringify(output).length : 0,
          executionTime: 0,
          backend: 'policy',
          success: false,
          error: `POLICY_VIOLATION: ${violation.reason}`,
          metadata: {
            policyViolation: true,
            violation
          }
        });
      }
    } catch (err) {
      console.warn('Failed to log policy violation:', err.message);
    }
  }
}

// Singleton instance
let engineInstance = null;

export function getModelPolicyEngine(config = {}) {
  if (!engineInstance) {
    engineInstance = new ModelPolicyEngine(config);
  }
  return engineInstance;
}

