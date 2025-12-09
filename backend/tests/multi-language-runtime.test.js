/**
 * Tests for Multi-Language Compute Runtime v2
 */

import { describe, it, before, after } from 'mocha';
import { expect } from 'chai';
import { FunctionRuntime } from '../src/compute/FunctionRuntime.js';
import { readFile, writeFile, mkdir, rm } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';

describe('Multi-Language Compute Runtime v2', () => {
  let runtime;
  const testFunctionsPath = './test-functions';
  const testSandboxPath = './test-sandbox';

  before(async () => {
    runtime = new FunctionRuntime({
      functionsPath: testFunctionsPath,
      sandboxPath: testSandboxPath
    });
    await runtime.initialize();
  });

  after(async () => {
    // Cleanup test directories
    if (existsSync(testFunctionsPath)) {
      await rm(testFunctionsPath, { recursive: true, force: true });
    }
    if (existsSync(testSandboxPath)) {
      await rm(testSandboxPath, { recursive: true, force: true });
    }
  });

  describe('JavaScript Runtime', () => {
    it('should execute JavaScript function', async () => {
      const functionId = 'test-js';
      const code = `
        function handler(params, context) {
          return { message: 'Hello from JS', value: params.value || 0 };
        }
      `;

      await runtime.createFunction(functionId, {
        language: 'javascript',
        code,
        timeout: 5000,
        memory: 64
      });

      const result = await runtime.executeFunction(functionId, { value: 42 }, {});

      expect(result).to.have.property('success', true);
      expect(result.result).to.have.property('message', 'Hello from JS');
      expect(result.result).to.have.property('value', 42);
    });
  });

  describe('Python Runtime', () => {
    it('should execute Python function', async () => {
      const functionId = 'test-python';
      const code = `
def handler(params, context):
    return {
        'message': 'Hello from Python',
        'value': params.get('value', 0)
    }
      `;

      await runtime.createFunction(functionId, {
        language: 'python',
        code,
        timeout: 5000,
        memory: 64
      });

      const result = await runtime.executeFunction(functionId, { value: 42 }, {});

      expect(result).to.have.property('success', true);
      expect(result.result).to.have.property('message', 'Hello from Python');
      expect(result.result).to.have.property('value', 42);
    });
  });

  describe('Go Runtime', () => {
    it('should compile and execute Go function', async function() {
      this.timeout(30000); // Go compilation may take time

      const functionId = 'test-go';
      const code = `
package main

import "encoding/json"

func handler(params map[string]interface{}, context map[string]interface{}) interface{} {
    value, _ := params["value"].(float64)
    return map[string]interface{}{
        "message": "Hello from Go",
        "value": value,
    }
}
      `;

      try {
        await runtime.createFunction(functionId, {
          language: 'go',
          code,
          timeout: 10000,
          memory: 128
        });

        const result = await runtime.executeFunction(functionId, { value: 42 }, {});

        expect(result).to.have.property('success', true);
        expect(result.result).to.have.property('message', 'Hello from Go');
      } catch (err) {
        // Skip if Go compiler not available
        if (err.message.includes('Go compiler not found')) {
          this.skip();
        }
        throw err;
      }
    });
  });

  describe('Rust Runtime', () => {
    it('should compile and execute Rust function', async function() {
      this.timeout(30000); // Rust compilation may take time

      const functionId = 'test-rust';
      const code = `
use serde_json::Value;

fn handler(params: Value, context: Value) -> Value {
    let value = params["value"].as_f64().unwrap_or(0.0);
    serde_json::json!({
        "message": "Hello from Rust",
        "value": value
    })
}
      `;

      try {
        await runtime.createFunction(functionId, {
          language: 'rust',
          code,
          timeout: 10000,
          memory: 128
        });

        const result = await runtime.executeFunction(functionId, { value: 42 }, {});

        expect(result).to.have.property('success', true);
        expect(result.result).to.have.property('message', 'Hello from Rust');
      } catch (err) {
        // Skip if Rust compiler not available
        if (err.message.includes('Rust compiler not found')) {
          this.skip();
        }
        throw err;
      }
    });
  });

  describe('Ruby Runtime', () => {
    it('should execute Ruby function', async function() {
      const functionId = 'test-ruby';
      const code = `
def handler(params, context)
  {
    message: 'Hello from Ruby',
    value: params[:value] || params['value'] || 0
  }
end
      `;

      try {
        await runtime.createFunction(functionId, {
          language: 'ruby',
          code,
          timeout: 5000,
          memory: 64
        });

        const result = await runtime.executeFunction(functionId, { value: 42 }, {});

        expect(result).to.have.property('success', true);
        expect(result.result).to.have.property('message', 'Hello from Ruby');
      } catch (err) {
        // Skip if Ruby not available
        if (err.message.includes('spawn ruby')) {
          this.skip();
        }
        throw err;
      }
    });
  });

  describe('PHP Runtime', () => {
    it('should execute PHP function', async function() {
      const functionId = 'test-php';
      const code = `
function handler($params, $context) {
    return [
        'message' => 'Hello from PHP',
        'value' => $params['value'] ?? 0
    ];
}
      `;

      try {
        await runtime.createFunction(functionId, {
          language: 'php',
          code,
          timeout: 5000,
          memory: 64
        });

        const result = await runtime.executeFunction(functionId, { value: 42 }, {});

        expect(result).to.have.property('success', true);
        expect(result.result).to.have.property('message', 'Hello from PHP');
      } catch (err) {
        // Skip if PHP not available
        if (err.message.includes('spawn php')) {
          this.skip();
        }
        throw err;
      }
    });
  });

  describe('Lua Runtime', () => {
    it('should execute Lua function', async function() {
      const functionId = 'test-lua';
      const code = `
function handler(params, context)
    return {
        message = "Hello from Lua",
        value = params.value or 0
    }
end
      `;

      try {
        await runtime.createFunction(functionId, {
          language: 'lua',
          code,
          timeout: 5000,
          memory: 64
        });

        const result = await runtime.executeFunction(functionId, { value: 42 }, {});

        expect(result).to.have.property('success', true);
        expect(result.result).to.have.property('message', 'Hello from Lua');
      } catch (err) {
        // Skip if Lua not available
        if (err.message.includes('spawn lua')) {
          this.skip();
        }
        throw err;
      }
    });
  });

  describe('Per-Function Configuration', () => {
    it('should support custom timeout', async () => {
      const functionId = 'test-timeout';
      const code = `
        function handler(params, context) {
          return { message: 'Timeout test' };
        }
      `;

      await runtime.createFunction(functionId, {
        language: 'javascript',
        code,
        timeout: 1000,
        memory: 64
      });

      const config = JSON.parse(await readFile(join(testFunctionsPath, functionId, 'config.json'), 'utf-8'));
      expect(config).to.have.property('timeout', 1000);
    });

    it('should support custom memory limit', async () => {
      const functionId = 'test-memory';
      const code = `
        function handler(params, context) {
          return { message: 'Memory test' };
        }
      `;

      await runtime.createFunction(functionId, {
        language: 'javascript',
        code,
        timeout: 5000,
        memory: 256
      });

      const config = JSON.parse(await readFile(join(testFunctionsPath, functionId, 'config.json'), 'utf-8'));
      expect(config).to.have.property('memory', 256);
    });

    it('should support custom runtime', async () => {
      const functionId = 'test-runtime';
      const code = `
        function handler(params, context) {
          return { message: 'Runtime test' };
        }
      `;

      await runtime.createFunction(functionId, {
        language: 'javascript',
        code,
        runtime: 'node18',
        timeout: 5000,
        memory: 64
      });

      const config = JSON.parse(await readFile(join(testFunctionsPath, functionId, 'config.json'), 'utf-8'));
      expect(config).to.have.property('runtime', 'node18');
    });
  });

  describe('File Extensions', () => {
    it('should use correct file extension for each language', () => {
      expect(runtime.getFileExtension('javascript')).to.equal('.js');
      expect(runtime.getFileExtension('python')).to.equal('.py');
      expect(runtime.getFileExtension('go')).to.equal('.go');
      expect(runtime.getFileExtension('rust')).to.equal('.rs');
      expect(runtime.getFileExtension('ruby')).to.equal('.rb');
      expect(runtime.getFileExtension('php')).to.equal('.php');
      expect(runtime.getFileExtension('lua')).to.equal('.lua');
    });
  });

  describe('Default Runtimes', () => {
    it('should return correct default runtime for each language', () => {
      expect(runtime.getDefaultRuntime('javascript')).to.equal('node');
      expect(runtime.getDefaultRuntime('python')).to.equal('python3');
      expect(runtime.getDefaultRuntime('go')).to.equal('go');
      expect(runtime.getDefaultRuntime('rust')).to.equal('rustc');
      expect(runtime.getDefaultRuntime('ruby')).to.equal('ruby');
      expect(runtime.getDefaultRuntime('php')).to.equal('php');
      expect(runtime.getDefaultRuntime('lua')).to.equal('lua');
    });
  });
});

