/**
 * Tests for Service Mesh
 */

import { describe, it, before, after } from 'mocha';
import { expect } from 'chai';
import { getServiceMeshManager } from '../src/mesh/ServiceMeshManager.js';
import { getStorageManager } from '../src/core/storage/StorageManager.js';
import tls from 'tls';
import crypto from 'crypto';

describe('Service Mesh', () => {
  let mesh;
  let storageManager;

  before(async () => {
    mesh = getServiceMeshManager();
    await mesh.initialize();

    storageManager = getStorageManager();
    await storageManager.initialize();
  });

  describe('Service Registration', () => {
    it('should register a service', async () => {
      const result = await mesh.registerService('test-service', 'default', {
        address: 'localhost',
        port: 3001
      });

      expect(result).to.have.property('serviceId', 'test-service');
      expect(result).to.have.property('tenant', 'default');
      expect(result).to.have.property('fqdn', 'test-service.default.local');
      expect(result).to.have.property('cert');
      expect(result).to.have.property('key');
    });

    it('should generate correct FQDN format', async () => {
      const result = await mesh.registerService('api-service', 'tenant1', {
        address: 'localhost',
        port: 8080
      });

      expect(result.fqdn).to.equal('api-service.tenant1.local');
    });
  });

  describe('DNS Resolution', () => {
    it('should resolve DNS name', async () => {
      await mesh.registerService('dns-test', 'default', {
        address: '192.168.1.100',
        port: 3001
      });

      const result = await mesh.resolveDNS('dns-test.default.local');

      expect(result).to.not.be.null;
      expect(result).to.have.property('address', '192.168.1.100');
      expect(result).to.have.property('port', 3001);
      expect(result).to.have.property('serviceId', 'dns-test');
    });

    it('should return null for non-existent DNS name', async () => {
      const result = await mesh.resolveDNS('nonexistent.default.local');
      expect(result).to.be.null;
    });
  });

  describe('mTLS Certificates', () => {
    it('should generate CA certificate', () => {
      const caCert = mesh.getCACertificate();
      expect(caCert).to.be.a('string');
      expect(caCert).to.include('BEGIN CERTIFICATE');
      expect(caCert).to.include('END CERTIFICATE');
    });

    it('should generate service certificate', async () => {
      const result = await mesh.registerService('cert-test', 'default', {
        address: 'localhost',
        port: 3001
      });

      expect(result.cert).to.be.a('string');
      expect(result.cert).to.include('BEGIN CERTIFICATE');
      expect(result.key).to.be.a('string');
      expect(result.key).to.include('BEGIN');
    });

    it('should retrieve service certificate', async () => {
      await mesh.registerService('cert-retrieve', 'default', {
        address: 'localhost',
        port: 3001
      });

      const certData = await mesh.getServiceCertificate('cert-retrieve');
      expect(certData).to.not.be.null;
      expect(certData).to.have.property('cert');
      expect(certData).to.have.property('key');
    });
  });

  describe('Routing Table', () => {
    it('should add route', async () => {
      const route = await mesh.addRoute({
        id: 'route-1',
        source: 'service-a',
        destination: 'service-b',
        method: 'GET',
        path: '/api/*',
        priority: 10
      });

      expect(route).to.have.property('id', 'route-1');
      expect(route).to.have.property('source', 'service-a');
      expect(route).to.have.property('destination', 'service-b');
      expect(route).to.have.property('enabled', true);
    });

    it('should list routes', async () => {
      await mesh.addRoute({
        id: 'route-2',
        source: 'service-c',
        destination: 'service-d',
        priority: 5
      });

      const routes = await mesh.listRoutes();

      expect(routes).to.be.an('array');
      expect(routes.length).to.be.greaterThan(0);
      expect(routes.find(r => r.id === 'route-2')).to.not.be.undefined;
    });

    it('should filter routes by source', async () => {
      await mesh.addRoute({
        id: 'route-filter',
        source: 'filter-source',
        destination: 'filter-dest',
        priority: 1
      });

      const routes = await mesh.listRoutes('filter-source');
      expect(routes).to.be.an('array');
      expect(routes.every(r => r.source === 'filter-source')).to.be.true;
    });

    it('should remove route', async () => {
      await mesh.addRoute({
        id: 'route-remove',
        source: 'src',
        destination: 'dst'
      });

      const result = await mesh.removeRoute('route-remove');
      expect(result).to.have.property('success', true);

      const routes = await mesh.listRoutes();
      expect(routes.find(r => r.id === 'route-remove')).to.be.undefined;
    });
  });

  describe('ACL Rules', () => {
    it('should add allow rule', async () => {
      await mesh.registerService('acl-service', 'default', {
        address: 'localhost',
        port: 3001
      });

      const rule = await mesh.addACLRule('acl-service', {
        type: 'allow',
        target: 'target-service'
      });

      expect(rule).to.have.property('type', 'allow');
      expect(rule).to.have.property('target', 'target-service');
      expect(rule).to.have.property('id');
    });

    it('should add block rule', async () => {
      await mesh.registerService('acl-block', 'default', {
        address: 'localhost',
        port: 3001
      });

      const rule = await mesh.addACLRule('acl-block', {
        type: 'block',
        target: 'blocked-service'
      });

      expect(rule).to.have.property('type', 'block');
      expect(rule).to.have.property('target', 'blocked-service');
    });

    it('should check ACL - allow by default when no rules', async () => {
      await mesh.registerService('acl-default', 'default', {
        address: 'localhost',
        port: 3001
      });

      const result = await mesh.checkACL('acl-default', 'any-service');
      expect(result).to.have.property('allowed', true);
      expect(result).to.have.property('reason', 'no-rules');
    });

    it('should check ACL - block when blocked', async () => {
      await mesh.registerService('acl-blocked', 'default', {
        address: 'localhost',
        port: 3001
      });

      await mesh.addACLRule('acl-blocked', {
        type: 'block',
        target: 'blocked-target'
      });

      const result = await mesh.checkACL('acl-blocked', 'blocked-target');
      expect(result).to.have.property('allowed', false);
      expect(result).to.have.property('reason', 'blocked');
    });

    it('should check ACL - allow when explicitly allowed', async () => {
      await mesh.registerService('acl-allowed', 'default', {
        address: 'localhost',
        port: 3001
      });

      await mesh.addACLRule('acl-allowed', {
        type: 'allow',
        target: 'allowed-target'
      });

      const result = await mesh.checkACL('acl-allowed', 'allowed-target');
      expect(result).to.have.property('allowed', true);
      expect(result).to.have.property('reason', 'allowed');
    });

    it('should check ACL - deny when not in allow list', async () => {
      await mesh.registerService('acl-strict', 'default', {
        address: 'localhost',
        port: 3001
      });

      await mesh.addACLRule('acl-strict', {
        type: 'allow',
        target: 'only-this-service'
      });

      const result = await mesh.checkACL('acl-strict', 'other-service');
      expect(result).to.have.property('allowed', false);
      expect(result).to.have.property('reason', 'not-allowed');
    });

    it('should support wildcard patterns', async () => {
      await mesh.registerService('acl-wildcard', 'default', {
        address: 'localhost',
        port: 3001
      });

      await mesh.addACLRule('acl-wildcard', {
        type: 'allow',
        target: 'service-*'
      });

      expect(mesh.matchesPattern('service-1', 'service-*')).to.be.true;
      expect(mesh.matchesPattern('service-abc', 'service-*')).to.be.true;
      expect(mesh.matchesPattern('other-service', 'service-*')).to.be.false;
    });

    it('should remove ACL rule', async () => {
      await mesh.registerService('acl-remove', 'default', {
        address: 'localhost',
        port: 3001
      });

      const rule = await mesh.addACLRule('acl-remove', {
        type: 'allow',
        target: 'target-to-remove'
      });

      const result = await mesh.removeACLRule('acl-remove', rule.id);
      expect(result).to.have.property('success', true);
    });
  });

  describe('mTLS Handshake', () => {
    it('should generate valid certificate structure', async () => {
      const result = await mesh.registerService('mtls-test', 'default', {
        address: 'localhost',
        port: 3001
      });

      // Verify certificate format
      expect(result.cert).to.include('BEGIN CERTIFICATE');
      expect(result.cert).to.include('END CERTIFICATE');
      expect(result.key).to.include('BEGIN');
      expect(result.key).to.include('END');
    });

    it('should have CA certificate available', () => {
      const caCert = mesh.getCACertificate();
      expect(caCert).to.be.a('string');
      expect(caCert.length).to.be.greaterThan(0);
    });
  });

  describe('ACL Enforcement', () => {
    it('should enforce block rules', async () => {
      await mesh.registerService('enforce-block', 'default', {
        address: 'localhost',
        port: 3001
      });

      await mesh.addACLRule('enforce-block', {
        type: 'block',
        target: 'blocked-service'
      });

      const result = await mesh.checkACL('enforce-block', 'blocked-service');
      expect(result.allowed).to.be.false;
    });

    it('should enforce allow rules', async () => {
      await mesh.registerService('enforce-allow', 'default', {
        address: 'localhost',
        port: 3001
      });

      await mesh.addACLRule('enforce-allow', {
        type: 'allow',
        target: 'allowed-service'
      });

      const result = await mesh.checkACL('enforce-allow', 'allowed-service');
      expect(result.allowed).to.be.true;
    });

    it('should prioritize block over allow', async () => {
      await mesh.registerService('enforce-priority', 'default', {
        address: 'localhost',
        port: 3001
      });

      await mesh.addACLRule('enforce-priority', {
        type: 'allow',
        target: 'test-service'
      });

      await mesh.addACLRule('enforce-priority', {
        type: 'block',
        target: 'test-service'
      });

      // Block should take precedence
      const result = await mesh.checkACL('enforce-priority', 'test-service');
      expect(result.allowed).to.be.false;
    });
  });

  describe('Mesh Status', () => {
    it('should return mesh status', async () => {
      await mesh.registerService('status-test', 'default', {
        address: 'localhost',
        port: 3001
      });

      await mesh.addRoute({
        id: 'status-route',
        source: 'src',
        destination: 'dst'
      });

      const status = await mesh.getMeshStatus();

      expect(status).to.have.property('services');
      expect(status).to.have.property('routes');
      expect(status).to.have.property('aclRules');
      expect(status).to.have.property('certificates');
      expect(status.services).to.be.greaterThan(0);
    });
  });
});

