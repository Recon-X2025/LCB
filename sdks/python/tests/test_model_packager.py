"""
Unit tests for Model Packager
"""

import unittest
import tempfile
import shutil
import os
import json
import zipfile
from pathlib import Path
import sys

# Add parent directory to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

from localcloud.models.packager import ModelPackager, ModelInspector


class TestModelPackager(unittest.TestCase):
    """Test ModelPackager class."""
    
    def setUp(self):
        """Set up test fixtures."""
        self.temp_dir = tempfile.mkdtemp()
        self.packager = ModelPackager()
        self.inspector = ModelInspector()
    
    def tearDown(self):
        """Clean up test fixtures."""
        shutil.rmtree(self.temp_dir, ignore_errors=True)
    
    def test_package_basic(self):
        """Test basic model packaging."""
        # Create test model directory
        model_dir = os.path.join(self.temp_dir, 'test-model')
        os.makedirs(model_dir)
        
        # Create model files
        weights_file = os.path.join(model_dir, 'weights.pth')
        with open(weights_file, 'w') as f:
            f.write('fake weights data')
        
        config_file = os.path.join(model_dir, 'config.json')
        with open(config_file, 'w') as f:
            json.dump({'model_type': 'test'}, f)
        
        # Package model
        output_path = os.path.join(self.temp_dir, 'test-model.lcbmodel')
        result = self.packager.package(model_dir, output_path)
        
        # Verify package was created
        self.assertTrue(os.path.exists(output_path))
        self.assertEqual(result, output_path)
        
        # Verify package contents
        with zipfile.ZipFile(output_path, 'r') as zipf:
            self.assertIn('model.json', zipf.namelist())
            self.assertIn('weights.pth', zipf.namelist())
            self.assertIn('config.json', zipf.namelist())
    
    def test_package_with_metadata(self):
        """Test packaging with custom metadata."""
        # Create test model directory
        model_dir = os.path.join(self.temp_dir, 'test-model')
        os.makedirs(model_dir)
        
        # Create model file
        weights_file = os.path.join(model_dir, 'weights.pth')
        with open(weights_file, 'w') as f:
            f.write('fake weights')
        
        # Package with metadata
        output_path = os.path.join(self.temp_dir, 'test-model.lcbmodel')
        metadata = {
            'name': 'Test Model',
            'description': 'A test model',
            'version': '2.0.0',
            'framework': 'pytorch'
        }
        self.packager.package(model_dir, output_path, metadata=metadata)
        
        # Verify metadata
        with zipfile.ZipFile(output_path, 'r') as zipf:
            model_json = json.loads(zipf.read('model.json').decode('utf-8'))
            self.assertEqual(model_json['name'], 'Test Model')
            self.assertEqual(model_json['description'], 'A test model')
            self.assertEqual(model_json['version'], '2.0.0')
            self.assertEqual(model_json['framework'], 'pytorch')
    
    def test_package_invalid_directory(self):
        """Test packaging with invalid directory."""
        invalid_dir = os.path.join(self.temp_dir, 'nonexistent')
        
        with self.assertRaises(ValueError):
            self.packager.package(invalid_dir, 'output.lcbmodel')
    
    def test_package_empty_directory(self):
        """Test packaging with empty directory."""
        empty_dir = os.path.join(self.temp_dir, 'empty')
        os.makedirs(empty_dir)
        
        with self.assertRaises(ValueError):
            self.packager.package(empty_dir, 'output.lcbmodel')
    
    def test_package_checksums(self):
        """Test that checksums are calculated correctly."""
        # Create test model directory
        model_dir = os.path.join(self.temp_dir, 'test-model')
        os.makedirs(model_dir)
        
        # Create model file
        weights_file = os.path.join(model_dir, 'weights.pth')
        test_data = 'test weights data'
        with open(weights_file, 'w') as f:
            f.write(test_data)
        
        # Package model
        output_path = os.path.join(self.temp_dir, 'test-model.lcbmodel')
        self.packager.package(model_dir, output_path)
        
        # Verify checksums in metadata
        with zipfile.ZipFile(output_path, 'r') as zipf:
            model_json = json.loads(zipf.read('model.json').decode('utf-8'))
            self.assertIn('checksums', model_json)
            self.assertIn('weights.pth', model_json['checksums'])
    
    def test_inspect_basic(self):
        """Test basic model inspection."""
        # Create and package a model
        model_dir = os.path.join(self.temp_dir, 'test-model')
        os.makedirs(model_dir)
        
        weights_file = os.path.join(model_dir, 'weights.pth')
        with open(weights_file, 'w') as f:
            f.write('test weights')
        
        output_path = os.path.join(self.temp_dir, 'test-model.lcbmodel')
        self.packager.package(model_dir, output_path)
        
        # Inspect model
        result = self.inspector.inspect(output_path)
        
        # Verify inspection results
        self.assertIn('metadata', result)
        self.assertIn('valid', result)
        self.assertTrue(result['valid'])
        self.assertEqual(result['metadata']['name'], 'test-model')
    
    def test_inspect_invalid_file(self):
        """Test inspection of invalid file."""
        invalid_file = os.path.join(self.temp_dir, 'invalid.txt')
        with open(invalid_file, 'w') as f:
            f.write('not a model')
        
        with self.assertRaises(ValueError):
            self.inspector.inspect(invalid_file)
    
    def test_inspect_nonexistent_file(self):
        """Test inspection of nonexistent file."""
        nonexistent = os.path.join(self.temp_dir, 'nonexistent.lcbmodel')
        
        with self.assertRaises(ValueError):
            self.inspector.inspect(nonexistent)
    
    def test_inspect_checksum_verification(self):
        """Test checksum verification during inspection."""
        # Create and package a model
        model_dir = os.path.join(self.temp_dir, 'test-model')
        os.makedirs(model_dir)
        
        weights_file = os.path.join(model_dir, 'weights.pth')
        with open(weights_file, 'w') as f:
            f.write('test weights')
        
        output_path = os.path.join(self.temp_dir, 'test-model.lcbmodel')
        self.packager.package(model_dir, output_path)
        
        # Inspect - should be valid
        result = self.inspector.inspect(output_path)
        self.assertTrue(result['valid'])
        self.assertEqual(len(result['checksum_errors']), 0)
    
    def test_validate_model_directory(self):
        """Test model directory validation."""
        # Valid directory with model files
        model_dir = os.path.join(self.temp_dir, 'valid-model')
        os.makedirs(model_dir)
        
        weights_file = os.path.join(model_dir, 'weights.pth')
        with open(weights_file, 'w') as f:
            f.write('weights')
        
        # Should not raise
        try:
            self.packager._validate_model_directory(Path(model_dir))
        except ValueError:
            self.fail("_validate_model_directory raised ValueError unexpectedly")
        
        # Invalid directory without model files
        invalid_dir = os.path.join(self.temp_dir, 'invalid-model')
        os.makedirs(invalid_dir)
        
        with self.assertRaises(ValueError):
            self.packager._validate_model_directory(Path(invalid_dir))
    
    def test_collect_model_files(self):
        """Test model file collection."""
        model_dir = os.path.join(self.temp_dir, 'test-model')
        os.makedirs(model_dir)
        
        # Create various files
        weights_file = os.path.join(model_dir, 'weights.pth')
        with open(weights_file, 'w') as f:
            f.write('weights')
        
        config_file = os.path.join(model_dir, 'config.json')
        with open(config_file, 'w') as f:
            json.dump({}, f)
        
        hidden_file = os.path.join(model_dir, '.hidden')
        with open(hidden_file, 'w') as f:
            f.write('hidden')
        
        # Collect files
        files = self.packager._collect_model_files(Path(model_dir))
        
        # Verify
        file_names = [f.name for f in files]
        self.assertIn('weights.pth', file_names)
        self.assertIn('config.json', file_names)
        self.assertNotIn('.hidden', file_names)  # Hidden files excluded


if __name__ == '__main__':
    unittest.main()

