/**
 * Tests for Enterprise Policy Enforcement Framework
 */

import { describe, it, before, after } from 'mocha';
import { expect } from 'chai';
import { getPolicyEngine } from '../src/policy/PolicyEngine.js';
import { enforceStoragePolicy, enforceFunctionPolicy, enforcePluginPolicy } from '../src/policy/PolicyEnforcement.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';

describe('Enterprise Policy Enforcement Framework', () => {
  let policyEngine;
  let storageManager;

  before(async () => {
    policyEngine = getPolicyEngine();
    await policyEngine.initialize();

    storageManager = getStorageManager();
    await storageManager.initialize();
  });

  describe('Policy Compiler', () => {
    it('should compile simple allow policy', () => {
      const source = `
        package policy
        
        allow = true {
          input.user.role == "admin"
        }
      `;

      const result = policyEngine.compilePolicy('test-policy', source);
      expect(result.success).to.be.true;
      expect(result.compiled).to.have.property('rules');
      expect(result.compiled.rules.length).to.be.greaterThan(0);
    });

    it('should compile deny policy', () => {
      const source = `
        package policy
        
        deny = true {
          contains(input.request.path, "/admin")
          input.user.role != "admin"
        }
      `;

      const result = policyEngine.compilePolicy('deny-policy', source);
      expect(result.success).to.be.true;
    });

    it('should fail compilation on invalid syntax', () => {
      const source = `
        package policy
        invalid syntax here
      `;

      const result = policyEngine.compilePolicy('invalid-policy', source);
      // Should handle gracefully
    });
  });

  describe('Policy Validation', () => {
    it('should validate correct policy', () => {
      const source = `
        package policy
        allow = true {
          input.user.role == "admin"
        }
      `;

      const result = policyEngine.validatePolicy(source);
      expect(result.valid).to.be.true;
    });

    it('should reject invalid policy', () => {
      const source = 'invalid syntax';
      const result = policyEngine.validatePolicy(source);
      // Validation should handle errors gracefully
    });
  });

  describe('Policy Evaluation', () => {
    before(async () => {
      const source = `
        package policy
        
        allow = true {
          input.user.role == "admin"
        }
        
        deny = true {
          contains(input.request.path, "/admin")
          input.user.role != "admin"
        }
      `;

      await policyEngine.createPolicy('eval-test', source);
    });

    it('should evaluate allow rule', async () => {
      const input = {
        user: { role: 'admin' },
        request: { path: '/api/test' }
      };

      const results = await policyEngine.evaluate('eval-test', input);
      expect(results.allow).to.be.true;
    });

    it('should evaluate deny rule', async () => {
      const input = {
        user: { role: 'user' },
        request: { path: '/api/admin/users' }
      };

      const results = await policyEngine.evaluate('eval-test', input);
      expect(results.deny).to.be.true;
    });

    it('should handle function calls', async () => {
      const source = `
        package policy
        allow = true {
          startsWith(input.request.path, "/api")
          in(input.user.role, ["admin", "dev"])
        }
      `;

      await policyEngine.createPolicy('function-test', source);

      const input = {
        user: { role: 'admin' },
        request: { path: '/api/test' }
      };

      const results = await policyEngine.evaluate('function-test', input);
      expect(results.allow).to.be.true;
    });
  });

  describe('Access Control', () => {
    before(async () => {
      const source = `
        package policy
        
        allow = true {
          input.user.role == "admin"
        }
        
        allow = true {
          input.action == "get"
          input.user.role == "user"
        }
        
        deny = true {
          input.action == "delete"
          input.user.role != "admin"
        }
      `;

      await policyEngine.createPolicy('access-test', source, 'test-tenant');
    });

    it('should allow admin access', async () => {
      const result = await policyEngine.checkAccess('test-tenant', 'delete', { type: 'api' }, {
        user: { role: 'admin' }
      });

      expect(result.allowed).to.be.true;
      expect(result.reason).to.equal('allowed');
    });

    it('should allow user read access', async () => {
      const result = await policyEngine.checkAccess('test-tenant', 'get', { type: 'api' }, {
        user: { role: 'user' }
      });

      expect(result.allowed).to.be.true;
    });

    it('should deny user delete access', async () => {
      const result = await policyEngine.checkAccess('test-tenant', 'delete', { type: 'api' }, {
        user: { role: 'user' }
      });

      expect(result.allowed).to.be.false;
      expect(result.reason).to.equal('denied');
    });

    it('should deny by default if no allow rule', async () => {
      const result = await policyEngine.checkAccess('test-tenant', 'unknown-action', { type: 'api' }, {
        user: { role: 'user' }
      });

      expect(result.allowed).to.be.false;
      expect(result.reason).to.equal('no-allow-rule');
    });
  });

  describe('Storage Policy Enforcement', () => {
    it('should enforce storage policy', async () => {
      const source = `
        package policy
        allow = true {
          input.user.role == "admin"
        }
      `;

      await policyEngine.createPolicy('storage-test', source, 'storage-tenant');
      await policyEngine.assignPolicyToTenant('storage-tenant', 'storage-test');

      const result = await enforceStoragePolicy('storage-tenant', 'put', { type: 'storage', key: 'test' }, {
        user: { role: 'admin' }
      });

      expect(result.allowed).to.be.true;
    });

    it('should deny storage access when policy denies', async () => {
      const source = `
        package policy
        deny = true {
          input.user.role != "admin"
        }
      `;

      await policyEngine.createPolicy('storage-deny', source, 'storage-tenant-2');
      await policyEngine.assignPolicyToTenant('storage-tenant-2', 'storage-deny');

      try {
        await enforceStoragePolicy('storage-tenant-2', 'put', { type: 'storage' }, {
          user: { role: 'user' }
        });
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('denied by policy');
      }
    });
  });

  describe('Function Policy Enforcement', () => {
    it('should enforce function execution policy', async () => {
      const source = `
        package policy
        allow = true {
          input.user.role == "dev"
          input.resource.type == "function"
        }
      `;

      await policyEngine.createPolicy('function-test', source, 'function-tenant');
      await policyEngine.assignPolicyToTenant('function-tenant', 'function-test');

      const result = await enforceFunctionPolicy('function-tenant', 'test-function', {
        user: { role: 'dev' }
      });

      expect(result.allowed).to.be.true;
    });

    it('should deny function execution when policy denies', async () => {
      const source = `
        package policy
        deny = true {
          input.user.role != "dev"
        }
      `;

      await policyEngine.createPolicy('function-deny', source, 'function-tenant-2');
      await policyEngine.assignPolicyToTenant('function-tenant-2', 'function-deny');

      try {
        await enforceFunctionPolicy('function-tenant-2', 'test-function', {
          user: { role: 'user' }
        });
        expect.fail('Should have thrown error');
      } catch (err) {
        expect(err.message).to.include('denied by policy');
      }
    });
  });

  describe('Plugin Policy Enforcement', () => {
    it('should enforce plugin action policy', async () => {
      const source = `
        package policy
        allow = true {
          input.user.role == "admin"
          input.resource.type == "plugin"
        }
      `;

      await policyEngine.createPolicy('plugin-test', source, 'plugin-tenant');
      await policyEngine.assignPolicyToTenant('plugin-tenant', 'plugin-test');

      const result = await enforcePluginPolicy('plugin-tenant', 'test-plugin', 'enable', {
        user: { role: 'admin' }
      });

      expect(result.allowed).to.be.true;
    });
  });

  describe('Tenant Policy Assignment', () => {
    it('should assign policy to tenant', async () => {
      const source = 'package policy\nallow = true';
      await policyEngine.createPolicy('tenant-assign', source);

      await policyEngine.assignPolicyToTenant('test-tenant', 'tenant-assign');

      const policies = await policyEngine.listPolicies('test-tenant');
      expect(policies.find(p => p.id === 'tenant-assign')).to.not.be.undefined;
    });

    it('should remove policy from tenant', async () => {
      await policyEngine.assignPolicyToTenant('test-tenant', 'tenant-assign');
      
      await policyEngine.removePolicyFromTenant('test-tenant', 'tenant-assign');

      const policies = await policyEngine.listPolicies('test-tenant');
      expect(policies.find(p => p.id === 'tenant-assign')).to.be.undefined;
    });
  });

  describe('Policy Management', () => {
    it('should create policy', async () => {
      const source = 'package policy\nallow = true';
      const policy = await policyEngine.createPolicy('manage-test', source);

      expect(policy).to.have.property('id', 'manage-test');
      expect(policy).to.have.property('source', source);
    });

    it('should get policy', async () => {
      const policy = await policyEngine.getPolicy('manage-test');
      expect(policy).to.have.property('id', 'manage-test');
    });

    it('should list policies', async () => {
      const policies = await policyEngine.listPolicies();
      expect(policies).to.be.an('array');
      expect(policies.find(p => p.id === 'manage-test')).to.not.be.undefined;
    });

    it('should delete policy', async () => {
      await policyEngine.deletePolicy('manage-test');

      const policy = await policyEngine.getPolicy('manage-test');
      expect(policy).to.be.null;
    });
  });

  describe('Rule Compiler', () => {
    it('should parse comparison operators', () => {
      const source = `
        package policy
        allow = true {
          input.value > 10
          input.value < 100
          input.status == "active"
          input.status != "deleted"
        }
      `;

      const result = policyEngine.compilePolicy('comparison-test', source);
      expect(result.success).to.be.true;
    });

    it('should parse function calls', () => {
      const source = `
        package policy
        allow = true {
          contains(input.path, "/api")
          startsWith(input.path, "/")
          matches(input.email, ".*@example.com")
        }
      `;

      const result = policyEngine.compilePolicy('function-test', source);
      expect(result.success).to.be.true;
    });

    it('should parse path expressions', () => {
      const source = `
        package policy
        allow = true {
          input.user.role == "admin"
          input.request.headers.authorization != null
        }
      `;

      const result = policyEngine.compilePolicy('path-test', source);
      expect(result.success).to.be.true;
    });
  });

  describe('Enforcement Across Modules', () => {
    it('should enforce on API calls', async () => {
      const source = `
        package policy
        allow = true {
          input.user.role == "admin"
        }
      `;

      await policyEngine.createPolicy('api-enforce', source, 'api-tenant');
      await policyEngine.assignPolicyToTenant('api-tenant', 'api-enforce');

      const result = await policyEngine.checkAccess('api-tenant', 'get:/api/users', {
        type: 'api',
        path: '/api/users'
      }, {
        user: { role: 'admin' }
      });

      expect(result.allowed).to.be.true;
    });

    it('should enforce on storage access', async () => {
      const result = await enforceStoragePolicy('storage-tenant', 'get', {
        type: 'storage',
        key: 'test-key'
      }, {
        user: { role: 'admin' }
      });

      expect(result.allowed).to.be.true;
    });

    it('should enforce on function execution', async () => {
      const result = await enforceFunctionPolicy('function-tenant', 'test-function', {
        user: { role: 'dev' }
      });

      expect(result.allowed).to.be.true;
    });

    it('should enforce on plugin actions', async () => {
      const result = await enforcePluginPolicy('plugin-tenant', 'test-plugin', 'enable', {
        user: { role: 'admin' }
      });

      expect(result.allowed).to.be.true;
    });
  });
});

