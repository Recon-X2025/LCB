/**
 * Policy Engine - LC-Policy (Rego-like) Language Parser and Evaluator
 */

import { EventEmitter } from 'events';
import { getStorageManager } from '../core/storage/StorageManager.js';

export class PolicyEngine extends EventEmitter {
  constructor() {
    super();
    this.storageManager = null;
    this.policies = new Map(); // policyId -> compiled policy
    this.tenantPolicies = new Map(); // tenant -> [policyIds]
    this.initialized = false;
  }

  /**
   * Initialize policy engine
   */
  async initialize() {
    if (this.initialized) {
      return;
    }

    this.storageManager = getStorageManager();
    await this.storageManager.initialize();

    // Load policies
    await this.loadPolicies();

    this.initialized = true;
    console.log('✓ Policy engine initialized');
  }

  /**
   * Compile policy from LC-Policy source
   */
  compilePolicy(policyId, source) {
    try {
      const ast = this.parsePolicy(source);
      const compiled = this.compileAST(ast);
      
      this.policies.set(policyId, {
        id: policyId,
        source,
        ast,
        compiled,
        compiledAt: new Date().toISOString()
      });

      return { success: true, policyId, compiled };
    } catch (err) {
      return { success: false, error: err.message };
    }
  }

  /**
   * Parse LC-Policy source to AST
   */
  parsePolicy(source) {
    const lines = source.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('#'));
    const ast = {
      rules: [],
      packages: []
    };

    let currentRule = null;
    let currentPackage = null;

    for (const line of lines) {
      // Package declaration
      if (line.startsWith('package ')) {
        currentPackage = line.replace('package ', '').trim();
        ast.packages.push(currentPackage);
        continue;
      }

      // Rule declaration: allow = true { ... }
      const ruleMatch = line.match(/^(\w+)\s*=\s*(.+?)\s*\{/);
      if (ruleMatch) {
        if (currentRule) {
          ast.rules.push(currentRule);
        }
        currentRule = {
          name: ruleMatch[1],
          value: this.parseValue(ruleMatch[2]),
          conditions: [],
          package: currentPackage
        };
        continue;
      }

      // Condition in rule body
      if (currentRule && line.includes('{')) {
        const condition = this.parseCondition(line);
        if (condition) {
          currentRule.conditions.push(condition);
        }
        continue;
      }

      // End of rule
      if (line === '}') {
        if (currentRule) {
          ast.rules.push(currentRule);
          currentRule = null;
        }
        continue;
      }

      // Inline condition
      if (currentRule && line) {
        const condition = this.parseCondition(line);
        if (condition) {
          currentRule.conditions.push(condition);
        }
      }
    }

    if (currentRule) {
      ast.rules.push(currentRule);
    }

    return ast;
  }

  /**
   * Parse value (true, false, string, number, variable)
   */
  parseValue(value) {
    value = value.trim();
    
    if (value === 'true') {
      return true;
    }
    if (value === 'false') {
      return false;
    }
    if (value === 'null') {
      return null;
    }
    
    // String
    if ((value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))) {
      return value.slice(1, -1);
    }
    
    // Number
    if (!isNaN(value) && value !== '') {
      return Number(value);
    }
    
    // Variable reference
    return { type: 'variable', name: value };
  }

  /**
   * Parse condition
   */
  parseCondition(condition) {
    condition = condition.trim();
    if (!condition || condition === '{' || condition === '}') {
      return null;
    }

    // Comparison: input.user.role == "admin"
    const comparisonMatch = condition.match(/^(.+?)\s*(==|!=|>=|<=|>|<)\s*(.+)$/);
    if (comparisonMatch) {
      return {
        type: 'comparison',
        left: this.parseExpression(comparisonMatch[1]),
        operator: comparisonMatch[2],
        right: this.parseExpression(comparisonMatch[3])
      };
    }

    // Function call: contains(input.path, "/admin")
    const functionMatch = condition.match(/^(\w+)\s*\((.+?)\)$/);
    if (functionMatch) {
      const args = functionMatch[2].split(',').map(a => this.parseExpression(a.trim()));
      return {
        type: 'function',
        name: functionMatch[1],
        args
      };
    }

    // Variable check: input.user
    if (condition.startsWith('input.')) {
      return {
        type: 'exists',
        path: condition.replace('input.', '').split('.')
      };
    }

    // Boolean expression
    if (condition === 'true' || condition === 'false') {
      return {
        type: 'literal',
        value: condition === 'true'
      };
    }

    return null;
  }

  /**
   * Parse expression (path, value, etc.)
   */
  parseExpression(expr) {
    expr = expr.trim();
    
    // String
    if ((expr.startsWith('"') && expr.endsWith('"')) ||
        (expr.startsWith("'") && expr.endsWith("'"))) {
      return { type: 'string', value: expr.slice(1, -1) };
    }
    
    // Number
    if (!isNaN(expr) && expr !== '') {
      return { type: 'number', value: Number(expr) };
    }
    
    // Boolean
    if (expr === 'true' || expr === 'false') {
      return { type: 'boolean', value: expr === 'true' };
    }
    
    // Path (input.xxx or data.xxx)
    if (expr.startsWith('input.') || expr.startsWith('data.')) {
      return { type: 'path', value: expr };
    }
    
    // Variable
    return { type: 'variable', value: expr };
  }

  /**
   * Compile AST to executable rules
   */
  compileAST(ast) {
    return {
      rules: ast.rules.map(rule => ({
        name: rule.name,
        value: rule.value,
        conditions: rule.conditions,
        package: rule.package
      })),
      packages: ast.packages
    };
  }

  /**
   * Evaluate policy for a request
   */
  async evaluate(policyId, input, data = {}) {
    await this.initialize();

    const policy = this.policies.get(policyId);
    if (!policy) {
      throw new Error(`Policy ${policyId} not found`);
    }

    // Evaluate all rules
    const results = {};
    for (const rule of policy.compiled.rules) {
      const result = await this.evaluateRule(rule, input, data);
      results[rule.name] = result;
    }

    return results;
  }

  /**
   * Evaluate a single rule
   */
  async evaluateRule(rule, input, data) {
    // Evaluate conditions
    let allConditionsMet = true;
    
    for (const condition of rule.conditions) {
      const conditionResult = await this.evaluateCondition(condition, input, data);
      if (!conditionResult) {
        allConditionsMet = false;
        break;
      }
    }

    // If all conditions met, return rule value
    if (allConditionsMet) {
      return this.resolveValue(rule.value, input, data);
    }

    // Default: undefined (rule doesn't apply)
    return undefined;
  }

  /**
   * Evaluate condition
   */
  async evaluateCondition(condition, input, data) {
    switch (condition.type) {
      case 'comparison':
        return this.evaluateComparison(condition, input, data);
      
      case 'function':
        return this.evaluateFunction(condition, input, data);
      
      case 'exists':
        return this.evaluateExists(condition, input, data);
      
      case 'literal':
        return condition.value;
      
      default:
        return false;
    }
  }

  /**
   * Evaluate comparison
   */
  evaluateComparison(condition, input, data) {
    const left = this.resolveExpression(condition.left, input, data);
    const right = this.resolveExpression(condition.right, input, data);

    switch (condition.operator) {
      case '==':
        return left === right;
      case '!=':
        return left !== right;
      case '>':
        return left > right;
      case '>=':
        return left >= right;
      case '<':
        return left < right;
      case '<=':
        return left <= right;
      default:
        return false;
    }
  }

  /**
   * Evaluate function
   */
  evaluateFunction(condition, input, data) {
    const args = condition.args.map(arg => this.resolveExpression(arg, input, data));

    switch (condition.name) {
      case 'contains':
        return String(args[0]).includes(String(args[1]));
      case 'startsWith':
        return String(args[0]).startsWith(String(args[1]));
      case 'endsWith':
        return String(args[0]).endsWith(String(args[1]));
      case 'matches': {
        const regex = new RegExp(String(args[1]));
        return regex.test(String(args[0]));
      }
      case 'in':
        return Array.isArray(args[1]) && args[1].includes(args[0]);
      default:
        return false;
    }
  }

  /**
   * Evaluate exists check
   */
  evaluateExists(condition, input, data) {
    const value = this.getPathValue(condition.path, input);
    return value !== undefined && value !== null;
  }

  /**
   * Resolve expression to value
   */
  resolveExpression(expr, input, data) {
    if (typeof expr === 'object' && expr !== null) {
      switch (expr.type) {
        case 'string':
        case 'number':
        case 'boolean':
          return expr.value;
        case 'path':
          if (expr.value.startsWith('input.')) {
            const path = expr.value.replace('input.', '').split('.');
            return this.getPathValue(path, input);
          } else if (expr.value.startsWith('data.')) {
            const path = expr.value.replace('data.', '').split('.');
            return this.getPathValue(path, data);
          }
          return undefined;
        case 'variable':
          return expr.value;
        default:
          return undefined;
      }
    }
    return expr;
  }

  /**
   * Get value from path (e.g., ['user', 'role'] from input.user.role)
   */
  getPathValue(path, obj) {
    if (!Array.isArray(path)) {
      path = [path];
    }
    
    let current = obj;
    for (const key of path) {
      if (current === null || current === undefined) {
        return undefined;
      }
      current = current[key];
    }
    return current;
  }

  /**
   * Resolve rule value
   */
  resolveValue(value, input, data) {
    if (typeof value === 'object' && value !== null && value.type === 'variable') {
      return this.resolveExpression({ type: 'path', value: `input.${value.name}` }, input, data);
    }
    return value;
  }

  /**
   * Load policy assignments and their source for a tenant.
   */
  async loadTenantPolicies(tenant) {
    const storedIds = await this.storageManager.get(`policy:tenant:${tenant}`);
    const policyIds = Array.isArray(storedIds) ? storedIds : [];
    this.tenantPolicies.set(tenant, policyIds);

    for (const policyId of policyIds) {
      if (this.policies.has(policyId)) {
        continue;
      }

      const storedPolicy = await this.storageManager.get(`policy:${policyId}`);
      if (!storedPolicy?.source) {
        throw new Error(`Assigned policy ${policyId} is missing or has no source`);
      }

      const compiled = this.compilePolicy(policyId, storedPolicy.source);
      if (!compiled.success) {
        throw new Error(`Stored policy ${policyId} could not be compiled: ${compiled.error}`);
      }
    }
  }

  /**
   * Check if action is allowed
   */
  async checkAccess(tenant, action, resource, context = {}) {
    await this.initialize();

    // Load tenant policies if not in memory
    if (!this.tenantPolicies.has(tenant)) {
      await this.loadTenantPolicies(tenant);
    }

    // Get policies for tenant
    const policyIds = this.tenantPolicies.get(tenant) || [];
    
    if (policyIds.length === 0) {
      // No policies = allow by default
      return { allowed: true, reason: 'no-policies' };
    }

    // Build input for policy evaluation
    const input = {
      tenant,
      action,
      resource,
      user: context.user || {},
      request: context.request || {},
      ...context
    };

    // Evaluate all policies
    let allowResult = undefined;
    let denyResult = undefined;

    for (const policyId of policyIds) {
      const policy = this.policies.get(policyId);
      if (!policy) {
        continue;
      }

      const results = await this.evaluate(policyId, input, {});
      
      // Check allow rule
      if (results.allow === true) {
        allowResult = { policyId, rule: 'allow' };
      }
      
      // Check deny rule
      if (results.deny === true) {
        denyResult = { policyId, rule: 'deny' };
      }
    }

    // Deny takes precedence
    if (denyResult) {
      return { allowed: false, reason: 'denied', policy: denyResult };
    }

    if (allowResult) {
      return { allowed: true, reason: 'allowed', policy: allowResult };
    }

    // Default: deny if no explicit allow
    return { allowed: false, reason: 'no-allow-rule' };
  }

  /**
   * Create policy
   */
  async createPolicy(policyId, source, tenant = null) {
    await this.initialize();

    const compileResult = this.compilePolicy(policyId, source);
    if (!compileResult.success) {
      throw new Error(`Policy compilation failed: ${compileResult.error}`);
    }

    const policy = {
      id: policyId,
      source,
      tenant,
      ...compileResult.compiled,
      createdAt: new Date().toISOString()
    };

    this.policies.set(policyId, policy);
    await this.savePolicy(policyId, policy);

    // Assign to tenant if specified
    if (tenant) {
      await this.assignPolicyToTenant(tenant, policyId);
    }

    this.emit('policy-created', { policyId, tenant });

    return policy;
  }

  /**
   * Assign policy to tenant
   */
  async assignPolicyToTenant(tenant, policyId) {
    await this.initialize();

    if (!this.tenantPolicies.has(tenant)) {
      this.tenantPolicies.set(tenant, []);
    }

    const policies = this.tenantPolicies.get(tenant);
    if (!policies.includes(policyId)) {
      policies.push(policyId);
      await this.saveTenantPolicies(tenant, policies);
    }

    this.emit('policy-assigned', { tenant, policyId });
  }

  /**
   * Remove policy from tenant
   */
  async removePolicyFromTenant(tenant, policyId) {
    await this.initialize();

    const policies = this.tenantPolicies.get(tenant) || [];
    const index = policies.indexOf(policyId);
    if (index !== -1) {
      policies.splice(index, 1);
      await this.saveTenantPolicies(tenant, policies);
    }

    this.emit('policy-removed', { tenant, policyId });
  }

  /**
   * Get policy
   */
  async getPolicy(policyId) {
    await this.initialize();

    const policy = this.policies.get(policyId);
    if (policy) {
      return {
        ...policy,
        compiled: undefined // Don't expose internal compiled structure
      };
    }

    // Try to load from storage
    const stored = await this.storageManager.get(`policy:${policyId}`);
    return stored;
  }

  /**
   * List policies
   */
  async listPolicies(tenant = null) {
    await this.initialize();

    let policies = Array.from(this.policies.values());

    if (tenant) {
      const tenantPolicyIds = this.tenantPolicies.get(tenant) || [];
      policies = policies.filter(p => tenantPolicyIds.includes(p.id));
    }

    return policies.map(p => ({
      id: p.id,
      tenant: p.tenant,
      createdAt: p.createdAt
    }));
  }

  /**
   * Delete policy
   */
  async deletePolicy(policyId) {
    await this.initialize();

    if (!this.policies.has(policyId)) {
      throw new Error(`Policy ${policyId} not found`);
    }

    // Remove from all tenants
    for (const [tenant, policies] of this.tenantPolicies.entries()) {
      if (policies.includes(policyId)) {
        await this.removePolicyFromTenant(tenant, policyId);
      }
    }

    this.policies.delete(policyId);
    await this.storageManager.delete(`policy:${policyId}`);

    this.emit('policy-deleted', { policyId });

    return { success: true };
  }

  /**
   * Validate policy syntax
   */
  validatePolicy(source) {
    try {
      const ast = this.parsePolicy(source);
      return { valid: true, ast };
    } catch (err) {
      return { valid: false, error: err.message };
    }
  }

  /**
   * Save policy to storage
   */
  async savePolicy(policyId, policy) {
    const policyData = {
      ...policy,
      compiled: undefined // Don't persist compiled structure
    };
    await this.storageManager.put(`policy:${policyId}`, policyData);
  }

  /**
   * Save tenant policies
   */
  async saveTenantPolicies(tenant, policies) {
    await this.storageManager.put(`policy:tenant:${tenant}`, policies);
  }

  /**
   * Load policies from storage
   */
  async loadPolicies() {
    try {
      // In production, would scan for policy:* keys
      // For now, policies are loaded on-demand
    } catch (err) {
      console.warn('Failed to load policies:', err.message);
    }
  }
}

// Singleton instance
let policyEngineInstance = null;

export function getPolicyEngine() {
  if (!policyEngineInstance) {
    policyEngineInstance = new PolicyEngine();
  }
  return policyEngineInstance;
}

