/**
 * Tests for Model Policy Engine
 * Tests policy evaluation and enforcement
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { getModelPolicyEngine } from '../src/policy/ModelPolicyEngine.js';
import { mkdir, rm } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

describe('ModelPolicyEngine', () => {
  let engine;
  let testDir;
  let policiesDir;
  
  beforeEach(async () => {
    testDir = join(process.cwd(), 'test-policy');
    policiesDir = join(testDir, 'policies');
    
    await mkdir(policiesDir, { recursive: true });
    
    engine = getModelPolicyEngine({
      policiesPath: policiesDir
    });
    
    await engine.initialize();
  });
  
  afterEach(async () => {
    // Clean up
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true, force: true });
    }
  });
  
  describe('Policy Management', () => {
    it('should set and get policy', async () => {
      const policy = {
        tenant: 'test-tenant',
        rules: [
          {
            id: 'rule-1',
            type: 'input',
            action: 'block',
            condition: {
              maxSize: 1000
            }
          }
        ]
      };
      
      await engine.setPolicy('test-tenant', policy);
      const retrieved = await engine.getPolicy('test-tenant');
      
      expect(retrieved).toBeDefined();
      expect(retrieved.rules.length).toBe(1);
      expect(retrieved.rules[0].id).toBe('rule-1');
    });
    
    it('should validate policy structure', async () => {
      const invalidPolicy = {
        rules: 'not-an-array'
      };
      
      await expect(engine.setPolicy('test-tenant', invalidPolicy)).rejects.toThrow();
    });
    
    it('should delete policy', async () => {
      const policy = {
        tenant: 'test-tenant',
        rules: []
      };
      
      await engine.setPolicy('test-tenant', policy);
      await engine.deletePolicy('test-tenant');
      
      const retrieved = await engine.getPolicy('test-tenant');
      expect(retrieved).toBeNull();
    });
  });
  
  describe('Input Policy Enforcement', () => {
    it('should block input exceeding size limit', async () => {
      const policy = {
        tenant: 'test-tenant',
        rules: [
          {
            id: 'size-limit',
            type: 'input',
            action: 'block',
            condition: {
              maxSize: 100
            }
          }
        ]
      };
      
      await engine.setPolicy('test-tenant', policy);
      
      const largeInput = { data: 'x'.repeat(200) };
      const result = await engine.checkPolicy('test-tenant', 'model-1', largeInput);
      
      expect(result.allowed).toBe(false);
      expect(result.blocked).toBe(true);
      expect(result.violations.length).toBeGreaterThan(0);
    });
    
    it('should block input with forbidden keys', async () => {
      const policy = {
        tenant: 'test-tenant',
        rules: [
          {
            id: 'forbidden-keys',
            type: 'input',
            action: 'block',
            condition: {
              forbiddenKeys: ['password', 'secret']
            }
          }
        ]
      };
      
      await engine.setPolicy('test-tenant', policy);
      
      const input = { password: 'secret123', data: 'test' };
      const result = await engine.checkPolicy('test-tenant', 'model-1', input);
      
      expect(result.allowed).toBe(false);
      expect(result.violations.some(v => v.reason.includes('forbidden key'))).toBe(true);
    });
    
    it('should block input missing required keys', async () => {
      const policy = {
        tenant: 'test-tenant',
        rules: [
          {
            id: 'required-keys',
            type: 'input',
            action: 'block',
            condition: {
              requiredKeys: ['userId', 'data']
            }
          }
        ]
      };
      
      await engine.setPolicy('test-tenant', policy);
      
      const input = { data: 'test' }; // Missing userId
      const result = await engine.checkPolicy('test-tenant', 'model-1', input);
      
      expect(result.allowed).toBe(false);
      expect(result.violations.some(v => v.reason.includes('required key'))).toBe(true);
    });
    
    it('should allow input that passes all rules', async () => {
      const policy = {
        tenant: 'test-tenant',
        rules: [
          {
            id: 'size-limit',
            type: 'input',
            action: 'block',
            condition: {
              maxSize: 1000
            }
          }
        ]
      };
      
      await engine.setPolicy('test-tenant', policy);
      
      const input = { data: 'test' };
      const result = await engine.checkPolicy('test-tenant', 'model-1', input);
      
      expect(result.allowed).toBe(true);
      expect(result.violations.length).toBe(0);
    });
  });
  
  describe('Output Policy Enforcement', () => {
    it('should block output exceeding size limit', async () => {
      const policy = {
        tenant: 'test-tenant',
        rules: [
          {
            id: 'output-size',
            type: 'output',
            action: 'block',
            condition: {
              maxSize: 100
            }
          }
        ]
      };
      
      await engine.setPolicy('test-tenant', policy);
      
      const output = { result: 'x'.repeat(200) };
      const result = await engine.checkPolicy('test-tenant', 'model-1', {}, output);
      
      expect(result.allowed).toBe(false);
      expect(result.violations.some(v => v.reason.includes('size'))).toBe(true);
    });
    
    it('should block output with forbidden keys', async () => {
      const policy = {
        tenant: 'test-tenant',
        rules: [
          {
            id: 'output-forbidden',
            type: 'output',
            action: 'block',
            condition: {
              forbiddenKeys: ['sensitive']
            }
          }
        ]
      };
      
      await engine.setPolicy('test-tenant', policy);
      
      const output = { sensitive: 'data', result: 'ok' };
      const result = await engine.checkPolicy('test-tenant', 'model-1', {}, output);
      
      expect(result.allowed).toBe(false);
    });
  });
  
  describe('Model Policy Enforcement', () => {
    it('should block blocked models', async () => {
      const policy = {
        tenant: 'test-tenant',
        rules: [
          {
            id: 'blocked-models',
            type: 'model',
            action: 'block',
            condition: {
              blockedModels: ['model-1', 'model-2']
            }
          }
        ]
      };
      
      await engine.setPolicy('test-tenant', policy);
      
      const result = await engine.checkPolicy('test-tenant', 'model-1', {});
      
      expect(result.allowed).toBe(false);
      expect(result.violations.some(v => v.reason.includes('blocked'))).toBe(true);
    });
    
    it('should allow only allowed models', async () => {
      const policy = {
        tenant: 'test-tenant',
        rules: [
          {
            id: 'allowed-models',
            type: 'model',
            action: 'block',
            condition: {
              allowedModels: ['model-1', 'model-2']
            }
          }
        ]
      };
      
      await engine.setPolicy('test-tenant', policy);
      
      const result1 = await engine.checkPolicy('test-tenant', 'model-1', {});
      expect(result1.allowed).toBe(true);
      
      const result2 = await engine.checkPolicy('test-tenant', 'model-3', {});
      expect(result2.allowed).toBe(false);
    });
  });
  
  describe('Value Constraints', () => {
    it('should enforce value constraints', async () => {
      const policy = {
        tenant: 'test-tenant',
        rules: [
          {
            id: 'value-constraint',
            type: 'input',
            action: 'block',
            condition: {
              valueConstraints: [
                {
                  path: 'type',
                  operator: 'equals',
                  value: 'allowed'
                }
              ]
            }
          }
        ]
      };
      
      await engine.setPolicy('test-tenant', policy);
      
      const input1 = { type: 'allowed', data: 'test' };
      const result1 = await engine.checkPolicy('test-tenant', 'model-1', input1);
      expect(result1.allowed).toBe(true);
      
      const input2 = { type: 'forbidden', data: 'test' };
      const result2 = await engine.checkPolicy('test-tenant', 'model-1', input2);
      expect(result2.allowed).toBe(false);
    });
    
    it('should support nested paths', async () => {
      const policy = {
        tenant: 'test-tenant',
        rules: [
          {
            id: 'nested-path',
            type: 'input',
            action: 'block',
            condition: {
              valueConstraints: [
                {
                  path: 'user.role',
                  operator: 'in',
                  value: ['admin', 'user']
                }
              ]
            }
          }
        ]
      };
      
      await engine.setPolicy('test-tenant', policy);
      
      const input1 = { user: { role: 'admin' } };
      const result1 = await engine.checkPolicy('test-tenant', 'model-1', input1);
      expect(result1.allowed).toBe(true);
      
      const input2 = { user: { role: 'guest' } };
      const result2 = await engine.checkPolicy('test-tenant', 'model-1', input2);
      expect(result2.allowed).toBe(false);
    });
  });
  
  describe('Pattern Matching', () => {
    it('should enforce regex patterns', async () => {
      const policy = {
        tenant: 'test-tenant',
        rules: [
          {
            id: 'pattern-match',
            type: 'input',
            action: 'block',
            condition: {
              patterns: [
                {
                  path: 'email',
                  regex: '^[\\w-\\.]+@([\\w-]+\\.)+[\\w-]{2,4}$'
                }
              ]
            }
          }
        ]
      };
      
      await engine.setPolicy('test-tenant', policy);
      
      const input1 = { email: 'test@example.com' };
      const result1 = await engine.checkPolicy('test-tenant', 'model-1', input1);
      expect(result1.allowed).toBe(true);
      
      const input2 = { email: 'invalid-email' };
      const result2 = await engine.checkPolicy('test-tenant', 'model-1', input2);
      expect(result2.allowed).toBe(false);
    });
  });
  
  describe('Multiple Rules', () => {
    it('should evaluate multiple rules', async () => {
      const policy = {
        tenant: 'test-tenant',
        rules: [
          {
            id: 'rule-1',
            type: 'input',
            action: 'log',
            condition: {
              maxSize: 1000
            }
          },
          {
            id: 'rule-2',
            type: 'input',
            action: 'block',
            condition: {
              forbiddenKeys: ['password']
            }
          }
        ]
      };
      
      await engine.setPolicy('test-tenant', policy);
      
      const input = { password: 'secret', data: 'test' };
      const result = await engine.checkPolicy('test-tenant', 'model-1', input);
      
      // Should be blocked by rule-2
      expect(result.allowed).toBe(false);
      expect(result.violations.length).toBeGreaterThan(0);
    });
    
    it('should stop on first block rule', async () => {
      const policy = {
        tenant: 'test-tenant',
        rules: [
          {
            id: 'rule-1',
            type: 'input',
            action: 'block',
            condition: {
              forbiddenKeys: ['password']
            }
          },
          {
            id: 'rule-2',
            type: 'input',
            action: 'block',
            condition: {
              forbiddenKeys: ['secret']
            }
          }
        ]
      };
      
      await engine.setPolicy('test-tenant', policy);
      
      const input = { password: 'secret', secret: 'data' };
      const result = await engine.checkPolicy('test-tenant', 'model-1', input);
      
      // Should stop at first block
      expect(result.allowed).toBe(false);
      // May have only one violation if it stops early
      expect(result.violations.length).toBeGreaterThanOrEqual(1);
    });
  });
  
  describe('No Policy', () => {
    it('should allow when no policy exists', async () => {
      const result = await engine.checkPolicy('no-policy-tenant', 'model-1', {});
      
      expect(result.allowed).toBe(true);
      expect(result.violations.length).toBe(0);
    });
  });
});

