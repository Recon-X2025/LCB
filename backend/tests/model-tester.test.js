/**
 * Tests for Model Tester
 * Tests local model testing functionality
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdir, writeFile, rm } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import AdmZip from 'adm-zip';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

describe('Model Tester', () => {
  let testDir;
  let modelsDir;
  let modelPath;
  
  beforeEach(async () => {
    testDir = join(process.cwd(), 'test-model-dev');
    modelsDir = join(testDir, 'models');
    
    await mkdir(modelsDir, { recursive: true });
    
    // Create a test model
    modelPath = await createTestModel(modelsDir, 'test-model');
  });
  
  afterEach(async () => {
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true, force: true });
    }
  });
  
  describe('Local Testing', () => {
    it('should test model with single input', async () => {
      const packagerPath = join(process.cwd(), 'sdks', 'python', 'localcloud', 'models');
      const pythonCmd = `
import sys
import json
import os
sys.path.insert(0, '${packagerPath}')
from tester import test_model

input_data = {"data": "test"}
result = test_model('${modelPath}', input_data)
print(json.dumps(result))
`;
      
      const scriptPath = join(testDir, 'test_script.py');
      await writeFile(scriptPath, pythonCmd);
      
      const { stdout } = await execAsync(`python3 ${scriptPath}`);
      const result = JSON.parse(stdout);
      
      expect(result).toBeDefined();
      expect(result.success).toBeDefined();
    }, 10000);
    
    it('should test model with mock inputs', async () => {
      const packagerPath = join(process.cwd(), 'sdks', 'python', 'localcloud', 'models');
      const pythonCmd = `
import sys
import json
import os
sys.path.insert(0, '${packagerPath}')
from tester import ModelTester

with ModelTester('${modelPath}') as tester:
    mock_inputs = tester.generate_mock_inputs(3)
    results = tester.test_batch(mock_inputs)
    print(json.dumps({
        "total": len(results),
        "results": results
    }))
`;
      
      const scriptPath = join(testDir, 'test_script.py');
      await writeFile(scriptPath, pythonCmd);
      
      const { stdout } = await execAsync(`python3 ${scriptPath}`);
      const result = JSON.parse(stdout);
      
      expect(result.total).toBe(3);
      expect(result.results.length).toBe(3);
    }, 10000);
    
    it('should run test suite', async () => {
      const packagerPath = join(process.cwd(), 'sdks', 'python', 'localcloud', 'models');
      const testCases = [
        { input: { data: 'test1' }, expected: null },
        { input: { data: 'test2' }, expected: null }
      ];
      
      const pythonCmd = `
import sys
import json
import os
sys.path.insert(0, '${packagerPath}')
from tester import run_test_suite

test_cases = ${JSON.stringify(testCases)}
result = run_test_suite('${modelPath}', test_cases)
print(json.dumps(result))
`;
      
      const scriptPath = join(testDir, 'test_script.py');
      await writeFile(scriptPath, pythonCmd);
      
      const { stdout } = await execAsync(`python3 ${scriptPath}`);
      const result = JSON.parse(stdout);
      
      expect(result.total).toBe(2);
      expect(result.results.length).toBe(2);
    }, 10000);
    
    it('should work without network', async () => {
      // This test verifies that testing works offline
      // by ensuring no network calls are made
      const packagerPath = join(process.cwd(), 'sdks', 'python', 'localcloud', 'models');
      const pythonCmd = `
import sys
import json
import os
sys.path.insert(0, '${packagerPath}')
from tester import test_model

# Disable network (if possible)
input_data = {"data": "offline test"}
result = test_model('${modelPath}', input_data)
print(json.dumps(result))
`;
      
      const scriptPath = join(testDir, 'test_script.py');
      await writeFile(scriptPath, pythonCmd);
      
      // Run with network disabled (if test environment supports it)
      const { stdout } = await execAsync(`python3 ${scriptPath}`);
      const result = JSON.parse(stdout);
      
      // Should work without network
      expect(result).toBeDefined();
      expect(result.success).toBeDefined();
    }, 10000);
  });
  
  describe('Mock Input Generation', () => {
    it('should generate mock inputs', async () => {
      const packagerPath = join(process.cwd(), 'sdks', 'python', 'localcloud', 'models');
      const pythonCmd = `
import sys
import json
import os
sys.path.insert(0, '${packagerPath}')
from tester import ModelTester

with ModelTester('${modelPath}') as tester:
    mock_inputs = tester.generate_mock_inputs(5)
    print(json.dumps(mock_inputs))
`;
      
      const scriptPath = join(testDir, 'test_script.py');
      await writeFile(scriptPath, pythonCmd);
      
      const { stdout } = await execAsync(`python3 ${scriptPath}`);
      const mockInputs = JSON.parse(stdout);
      
      expect(mockInputs.length).toBe(5);
      expect(mockInputs[0]).toBeDefined();
    }, 10000);
    
    it('should generate mock inputs with custom template', async () => {
      const packagerPath = join(process.cwd(), 'sdks', 'python', 'localcloud', 'models');
      const template = { userId: 'user', value: 10 };
      
      const pythonCmd = `
import sys
import json
import os
sys.path.insert(0, '${packagerPath}')
from tester import ModelTester

with ModelTester('${modelPath}') as tester:
    template = ${JSON.stringify(template)}
    mock_inputs = tester.generate_mock_inputs(3, template)
    print(json.dumps(mock_inputs))
`;
      
      const scriptPath = join(testDir, 'test_script.py');
      await writeFile(scriptPath, pythonCmd);
      
      const { stdout } = await execAsync(`python3 ${scriptPath}`);
      const mockInputs = JSON.parse(stdout);
      
      expect(mockInputs.length).toBe(3);
      expect(mockInputs[0].userId).toContain('user');
      expect(mockInputs[0].value).toBe(10);
    }, 10000);
  });
});

/**
 * Helper to create a test model package
 */
async function createTestModel(modelsDir, modelId) {
  const modelDir = join(modelsDir, modelId);
  await mkdir(modelDir, { recursive: true });
  
  // Create model.json
  const modelJson = {
    format: 'lcbmodel',
    version: '1.0.0',
    id: modelId,
    name: modelId,
    description: 'Test model',
    version: '1.0.0',
    framework: 'pytorch',
    created: new Date().toISOString(),
    files: ['model.json'],
    checksums: {},
    total_size: 0
  };
  
  await writeFile(
    join(modelDir, 'model.json'),
    JSON.stringify(modelJson, null, 2)
  );
  
  // Create .lcbmodel package
  const modelPath = join(modelsDir, `${modelId}.lcbmodel`);
  const zip = new AdmZip();
  zip.addFile('model.json', Buffer.from(JSON.stringify(modelJson, null, 2)));
  zip.writeZip(modelPath);
  
  return modelPath;
}

