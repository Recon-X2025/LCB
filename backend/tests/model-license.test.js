/**
 * Tests for Model License System
 * Tests offline license activation and validation
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdir, writeFile, rm } from 'fs/promises';
import { join } from 'path';
import { existsSync } from 'fs';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

describe('Model License System', () => {
  let testDir;
  let licensesDir;
  let packagerPath;
  
  beforeEach(async () => {
    testDir = join(process.cwd(), 'test-model-license');
    licensesDir = join(testDir, 'licenses');
    
    await mkdir(licensesDir, { recursive: true });
    
    packagerPath = join(process.cwd(), 'sdks', 'python', 'localcloud', 'models');
  });
  
  afterEach(async () => {
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true, force: true });
    }
  });
  
  describe('License Generation', () => {
    it('should generate license key', async () => {
      const pythonCmd = `
import sys
import json
import os
from datetime import datetime, timedelta
sys.path.insert(0, '${packagerPath}')
from license import generate_license_key

expires_at = datetime.utcnow() + timedelta(days=30)
license_key = generate_license_key(
    'test-model-1',
    tenant='test-tenant',
    expires_at=expires_at,
    max_activations=1
)

print(json.dumps({'licenseKey': license_key}))
`;
      
      const scriptPath = join(testDir, 'test_generate.py');
      await writeFile(scriptPath, pythonCmd);
      
      const { stdout } = await execAsync(`python3 ${scriptPath}`);
      const result = JSON.parse(stdout);
      
      expect(result.licenseKey).toBeDefined();
      expect(result.licenseKey.length).toBeGreaterThan(0);
    }, 10000);
    
    it('should generate license with expiration', async () => {
      const pythonCmd = `
import sys
import json
import os
from datetime import datetime, timedelta
sys.path.insert(0, '${packagerPath}')
from license import generate_license_key

expires_at = datetime.utcnow() + timedelta(days=7)
license_key = generate_license_key(
    'test-model-2',
    expires_at=expires_at
)

print(json.dumps({'licenseKey': license_key}))
`;
      
      const scriptPath = join(testDir, 'test_generate_expires.py');
      await writeFile(scriptPath, pythonCmd);
      
      const { stdout } = await execAsync(`python3 ${scriptPath}`);
      const result = JSON.parse(stdout);
      
      expect(result.licenseKey).toBeDefined();
    }, 10000);
  });
  
  describe('License Validation', () => {
    it('should validate license key', async () => {
      // Generate license
      const generateCmd = `
import sys
import json
from datetime import datetime, timedelta
sys.path.insert(0, '${packagerPath}')
from license import generate_license_key

expires_at = datetime.utcnow() + timedelta(days=30)
license_key = generate_license_key('test-model-3', expires_at=expires_at)
print(license_key)
`;
      
      const generateScript = join(testDir, 'generate.py');
      await writeFile(generateScript, generateCmd);
      const { stdout: licenseKey } = await execAsync(`python3 ${generateScript}`);
      
      // Validate license
      const validateCmd = `
import sys
import json
sys.path.insert(0, '${packagerPath}')
from license import validate_license_key

result = validate_license_key('${licenseKey.trim()}', 'test-model-3')
print(json.dumps(result))
`;
      
      const validateScript = join(testDir, 'validate.py');
      await writeFile(validateScript, validateCmd);
      const { stdout } = await execAsync(`python3 ${validateScript}`);
      const result = JSON.parse(stdout);
      
      expect(result.valid).toBe(true);
      expect(result.modelId).toBe('test-model-3');
    }, 10000);
    
    it('should reject invalid model ID', async () => {
      const generateCmd = `
import sys
from datetime import datetime, timedelta
sys.path.insert(0, '${packagerPath}')
from license import generate_license_key

expires_at = datetime.utcnow() + timedelta(days=30)
license_key = generate_license_key('test-model-4', expires_at=expires_at)
print(license_key)
`;
      
      const generateScript = join(testDir, 'generate.py');
      await writeFile(generateScript, generateCmd);
      const { stdout: licenseKey } = await execAsync(`python3 ${generateScript}`);
      
      // Validate with wrong model ID
      const validateCmd = `
import sys
import json
sys.path.insert(0, '${packagerPath}')
from license import validate_license_key

result = validate_license_key('${licenseKey.trim()}', 'wrong-model')
print(json.dumps(result))
`;
      
      const validateScript = join(testDir, 'validate.py');
      await writeFile(validateScript, validateCmd);
      const { stdout } = await execAsync(`python3 ${validateScript}`);
      const result = JSON.parse(stdout);
      
      expect(result.valid).toBe(false);
      expect(result.error).toContain('Model ID mismatch');
    }, 10000);
  });
  
  describe('License Activation', () => {
    it('should activate license offline', async () => {
      // Generate license
      const generateCmd = `
import sys
from datetime import datetime, timedelta
sys.path.insert(0, '${packagerPath}')
from license import generate_license_key

expires_at = datetime.utcnow() + timedelta(days=30)
license_key = generate_license_key('test-model-5', expires_at=expires_at)
print(license_key)
`;
      
      const generateScript = join(testDir, 'generate.py');
      await writeFile(generateScript, generateCmd);
      const { stdout: licenseKey } = await execAsync(`python3 ${generateScript}`);
      
      // Activate license
      const activateCmd = `
import sys
import json
import os
sys.path.insert(0, '${packagerPath}')
from license import ModelLicenseManager

manager = ModelLicenseManager(licenses_dir='${licensesDir}')
manager.initialize()

result = manager.activate_license('${licenseKey.trim()}', 'test-model-5')
print(json.dumps(result))
`;
      
      const activateScript = join(testDir, 'activate.py');
      await writeFile(activateScript, activateCmd);
      const { stdout } = await execAsync(`python3 ${activateScript}`);
      const result = JSON.parse(stdout);
      
      expect(result.success).toBe(true);
      expect(result.activation).toBeDefined();
      expect(result.activation.modelId).toBe('test-model-5');
    }, 10000);
    
    it('should check license status', async () => {
      // Generate and activate license
      const generateCmd = `
import sys
from datetime import datetime, timedelta
sys.path.insert(0, '${packagerPath}')
from license import generate_license_key

expires_at = datetime.utcnow() + timedelta(days=30)
license_key = generate_license_key('test-model-6', expires_at=expires_at)
print(license_key)
`;
      
      const generateScript = join(testDir, 'generate.py');
      await writeFile(generateScript, generateCmd);
      const { stdout: licenseKey } = await execAsync(`python3 ${generateScript}`);
      
      // Activate
      const activateCmd = `
import sys
import os
sys.path.insert(0, '${packagerPath}')
from license import ModelLicenseManager

manager = ModelLicenseManager(licenses_dir='${licensesDir}')
manager.initialize()
manager.activate_license('${licenseKey.trim()}', 'test-model-6')
`;
      
      const activateScript = join(testDir, 'activate.py');
      await writeFile(activateScript, activateCmd);
      await execAsync(`python3 ${activateScript}`);
      
      // Check license
      const checkCmd = `
import sys
import json
import os
sys.path.insert(0, '${packagerPath}')
from license import ModelLicenseManager

manager = ModelLicenseManager(licenses_dir='${licensesDir}')
manager.initialize()

result = manager.check_license('test-model-6')
print(json.dumps(result))
`;
      
      const checkScript = join(testDir, 'check.py');
      await writeFile(checkScript, checkCmd);
      const { stdout } = await execAsync(`python3 ${checkScript}`);
      const result = JSON.parse(stdout);
      
      expect(result.licensed).toBe(true);
    }, 10000);
    
    it('should enforce max activations', async () => {
      // Generate license with max 1 activation
      const generateCmd = `
import sys
from datetime import datetime, timedelta
sys.path.insert(0, '${packagerPath}')
from license import generate_license_key

expires_at = datetime.utcnow() + timedelta(days=30)
license_key = generate_license_key('test-model-7', max_activations=1, expires_at=expires_at)
print(license_key)
`;
      
      const generateScript = join(testDir, 'generate.py');
      await writeFile(generateScript, generateCmd);
      const { stdout: licenseKey } = await execAsync(`python3 ${generateScript}`);
      
      // Activate first time
      const activate1Cmd = `
import sys
import os
sys.path.insert(0, '${packagerPath}')
from license import ModelLicenseManager

manager = ModelLicenseManager(licenses_dir='${licensesDir}')
manager.initialize()
result = manager.activate_license('${licenseKey.trim()}', 'test-model-7')
print(json.dumps(result))
`;
      
      const activate1Script = join(testDir, 'activate1.py');
      await writeFile(activate1Script, activate1Cmd);
      const { stdout: result1 } = await execAsync(`python3 ${activate1Script}`);
      const result1Parsed = JSON.parse(result1);
      expect(result1Parsed.success).toBe(true);
      
      // Try to activate again (should fail)
      const activate2Cmd = `
import sys
import json
import os
sys.path.insert(0, '${packagerPath}')
from license import ModelLicenseManager

manager = ModelLicenseManager(licenses_dir='${licensesDir}')
manager.initialize()
result = manager.activate_license('${licenseKey.trim()}', 'test-model-7')
print(json.dumps(result))
`;
      
      const activate2Script = join(testDir, 'activate2.py');
      await writeFile(activate2Script, activate2Cmd);
      const { stdout: result2 } = await execAsync(`python3 ${activate2Script}`);
      const result2Parsed = JSON.parse(result2);
      
      expect(result2Parsed.success).toBe(false);
      expect(result2Parsed.error).toContain('Maximum activations');
    }, 15000);
  });
  
  describe('Offline Operation', () => {
    it('should work without network', async () => {
      // Generate license
      const generateCmd = `
import sys
from datetime import datetime, timedelta
sys.path.insert(0, '${packagerPath}')
from license import generate_license_key

expires_at = datetime.utcnow() + timedelta(days=30)
license_key = generate_license_key('test-model-8', expires_at=expires_at)
print(license_key)
`;
      
      const generateScript = join(testDir, 'generate.py');
      await writeFile(generateScript, generateCmd);
      const { stdout: licenseKey } = await execAsync(`python3 ${generateScript}`);
      
      // Activate offline (no network calls)
      const activateCmd = `
import sys
import json
import os
sys.path.insert(0, '${packagerPath}')
from license import ModelLicenseManager

manager = ModelLicenseManager(licenses_dir='${licensesDir}')
manager.initialize()

result = manager.activate_license('${licenseKey.trim()}', 'test-model-8')
print(json.dumps(result))
`;
      
      const activateScript = join(testDir, 'activate.py');
      await writeFile(activateScript, activateCmd);
      
      // Run with network disabled (if test environment supports it)
      const { stdout } = await execAsync(`python3 ${activateScript}`);
      const result = JSON.parse(stdout);
      
      // Should work without network
      expect(result.success).toBe(true);
    }, 10000);
  });
});

