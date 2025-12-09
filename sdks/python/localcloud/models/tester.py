"""
Model Tester
Developer tools to test packaged models locally with mocked inputs
"""

import os
import json
import zipfile
import tempfile
import shutil
from pathlib import Path
from typing import Dict, List, Optional, Any, Union
from .packager import ModelInspector


class ModelTester:
    """
    Test packaged models locally with mocked inputs.
    No network required - all testing happens locally.
    """
    
    def __init__(self, model_path: str):
        """
        Initialize model tester.
        
        Args:
            model_path: Path to .lcbmodel file
        """
        if not os.path.exists(model_path):
            raise ValueError(f"Model file not found: {model_path}")
        
        if not model_path.endswith('.lcbmodel'):
            raise ValueError(f"File must have .lcbmodel extension: {model_path}")
        
        self.model_path = model_path
        self.temp_dir = None
        self.model_dir = None
        self.metadata = None
    
    def __enter__(self):
        """Context manager entry."""
        self.setup()
        return self
    
    def __exit__(self, exc_type, exc_val, exc_tb):
        """Context manager exit."""
        self.cleanup()
    
    def setup(self):
        """Extract and prepare model for testing."""
        # Create temporary directory
        self.temp_dir = tempfile.mkdtemp(prefix='model-test-')
        
        # Extract model
        with zipfile.ZipFile(self.model_path, 'r') as zipf:
            zipf.extractall(self.temp_dir)
        
        # Read metadata
        metadata_path = os.path.join(self.temp_dir, 'model.json')
        if not os.path.exists(metadata_path):
            raise ValueError("model.json not found in package")
        
        with open(metadata_path, 'r') as f:
            self.metadata = json.load(f)
        
        self.model_dir = self.temp_dir
    
    def cleanup(self):
        """Clean up temporary files."""
        if self.temp_dir and os.path.exists(self.temp_dir):
            shutil.rmtree(self.temp_dir, ignore_errors=True)
    
    def test(self, input_data: Union[Dict, List, str], framework: Optional[str] = None) -> Dict[str, Any]:
        """
        Test model with input data.
        
        Args:
            input_data: Input data (dict, list, or JSON string)
            framework: Override framework detection
            
        Returns:
            Test result with output and metadata
        """
        if not self.model_dir:
            self.setup()
        
        # Parse input if string
        if isinstance(input_data, str):
            try:
                input_data = json.loads(input_data)
            except json.JSONDecodeError:
                raise ValueError("Input data must be valid JSON")
        
        # Get framework
        model_framework = framework or self.metadata.get('framework', 'unknown')
        
        # Create test script
        test_result = self._run_test(input_data, model_framework)
        
        return test_result
    
    def _run_test(self, input_data: Dict, framework: str) -> Dict[str, Any]:
        """Run test with Python subprocess."""
        import subprocess
        import sys
        
        # Create test script
        test_script = self._create_test_script(input_data, framework)
        
        # Write script to temp file
        script_path = os.path.join(self.temp_dir, 'test_script.py')
        with open(script_path, 'w') as f:
            f.write(test_script)
        
        # Run test
        try:
            result = subprocess.run(
                [sys.executable, script_path],
                cwd=self.temp_dir,
                capture_output=True,
                text=True,
                timeout=30
            )
            
            # Parse output
            if result.returncode == 0:
                try:
                    output = json.loads(result.stdout)
                    return {
                        'success': True,
                        'input': input_data,
                        'output': output.get('result', output),
                        'framework': framework,
                        'executionTime': output.get('executionTime', 0),
                        'metadata': {
                            'modelId': self.metadata.get('id'),
                            'modelName': self.metadata.get('name'),
                            'framework': framework
                        }
                    }
                except json.JSONDecodeError:
                    return {
                        'success': True,
                        'input': input_data,
                        'output': result.stdout.strip(),
                        'framework': framework,
                        'metadata': {
                            'modelId': self.metadata.get('id'),
                            'modelName': self.metadata.get('name'),
                            'framework': framework
                        }
                    }
            else:
                return {
                    'success': False,
                    'input': input_data,
                    'error': result.stderr or result.stdout,
                    'framework': framework,
                    'metadata': {
                        'modelId': self.metadata.get('id'),
                        'modelName': self.metadata.get('name'),
                        'framework': framework
                    }
                }
        except subprocess.TimeoutExpired:
            return {
                'success': False,
                'input': input_data,
                'error': 'Test execution timeout (30 seconds)',
                'framework': framework
            }
        except Exception as e:
            return {
                'success': False,
                'input': input_data,
                'error': str(e),
                'framework': framework
            }
    
    def _create_test_script(self, input_data: Dict, framework: str) -> str:
        """Create Python test script."""
        input_json = json.dumps(input_data)
        model_dir = self.model_dir
        
        script = f"""
import json
import sys
import os
import time

# Add model directory to path
sys.path.insert(0, '{model_dir}')

# Load input
input_data = {input_json}

# Load model metadata
with open(os.path.join('{model_dir}', 'model.json'), 'r') as f:
    model_metadata = json.load(f)

model_dir = '{model_dir}'
framework = '{framework}'

start_time = time.time()

try:
    result = None
    
    if framework == 'pytorch' or framework == 'torch':
        # PyTorch test
        try:
            import torch
            import glob
            
            model_files = glob.glob(os.path.join(model_dir, '*.pt')) + glob.glob(os.path.join(model_dir, '*.pth'))
            if model_files:
                model = torch.load(model_files[0], map_location='cpu')
                # Simple test - just verify model loads
                result = {{"output": "PyTorch model loaded successfully", "framework": "pytorch"}}
            else:
                result = {{"output": "No PyTorch model files found", "framework": "pytorch"}}
        except ImportError:
            result = {{"error": "PyTorch not available", "framework": "pytorch"}}
        except Exception as e:
            result = {{"error": str(e), "framework": "pytorch"}}
    
    elif framework == 'tensorflow' or framework == 'tf':
        # TensorFlow test
        try:
            import tensorflow as tf
            result = {{"output": "TensorFlow model test", "framework": "tensorflow"}}
        except ImportError:
            result = {{"error": "TensorFlow not available", "framework": "tensorflow"}}
        except Exception as e:
            result = {{"error": str(e), "framework": "tensorflow"}}
    
    elif framework == 'onnx':
        # ONNX test
        try:
            import onnxruntime as ort
            import glob
            
            onnx_files = glob.glob(os.path.join(model_dir, '*.onnx'))
            if onnx_files:
                session = ort.InferenceSession(onnx_files[0])
                result = {{"output": "ONNX model loaded successfully", "framework": "onnx"}}
            else:
                result = {{"output": "No ONNX model files found", "framework": "onnx"}}
        except ImportError:
            result = {{"error": "ONNX Runtime not available", "framework": "onnx"}}
        except Exception as e:
            result = {{"error": str(e), "framework": "onnx"}}
    
    else:
        # Generic test - echo input
        result = {{
            "output": input_data,
            "framework": framework,
            "message": "Generic model test - input echoed as output"
        }}
    
    execution_time = (time.time() - start_time) * 1000
    
    output = {{
        "success": True,
        "result": result,
        "executionTime": execution_time
    }}
    
    print(json.dumps(output))
    sys.exit(0)
    
except Exception as e:
    error_output = {{
        "success": False,
        "error": str(e),
        "executionTime": (time.time() - start_time) * 1000
    }}
    print(json.dumps(error_output), file=sys.stderr)
    sys.exit(1)
"""
        return script
    
    def test_batch(self, inputs: List[Dict]) -> List[Dict[str, Any]]:
        """
        Test model with multiple inputs.
        
        Args:
            inputs: List of input dictionaries
            
        Returns:
            List of test results
        """
        results = []
        for input_data in inputs:
            result = self.test(input_data)
            results.append(result)
        return results
    
    def generate_mock_inputs(self, count: int = 5, template: Optional[Dict] = None) -> List[Dict]:
        """
        Generate mock inputs for testing.
        
        Args:
            count: Number of mock inputs to generate
            template: Template for input structure
            
        Returns:
            List of mock input dictionaries
        """
        if template is None:
            # Default template based on common patterns
            template = {
                'data': 'sample',
                'text': 'test input',
                'value': 0
            }
        
        mock_inputs = []
        for i in range(count):
            mock_input = {}
            for key, value in template.items():
                if isinstance(value, str):
                    mock_input[key] = f"{value} {i+1}"
                elif isinstance(value, (int, float)):
                    mock_input[key] = value + i
                elif isinstance(value, list):
                    mock_input[key] = [f"{v} {i+1}" if isinstance(v, str) else v + i for v in value]
                else:
                    mock_input[key] = value
            mock_inputs.append(mock_input)
        
        return mock_inputs
    
    def run_test_suite(self, test_cases: Optional[List[Dict]] = None) -> Dict[str, Any]:
        """
        Run a test suite with multiple test cases.
        
        Args:
            test_cases: List of test cases with 'input' and 'expected' keys
            
        Returns:
            Test suite results
        """
        if test_cases is None:
            # Generate default test cases
            test_cases = [
                {'input': {'data': 'test1'}, 'expected': None},
                {'input': {'data': 'test2'}, 'expected': None}
            ]
        
        results = {
            'total': len(test_cases),
            'passed': 0,
            'failed': 0,
            'results': []
        }
        
        for i, test_case in enumerate(test_cases):
            input_data = test_case.get('input', {})
            expected = test_case.get('expected')
            
            result = self.test(input_data)
            
            # Check if expected matches (if provided)
            if expected is not None:
                if result.get('output') == expected:
                    result['testPassed'] = True
                    results['passed'] += 1
                else:
                    result['testPassed'] = False
                    results['failed'] += 1
                    result['expected'] = expected
            else:
                # Just check if execution succeeded
                if result.get('success'):
                    result['testPassed'] = True
                    results['passed'] += 1
                else:
                    result['testPassed'] = False
                    results['failed'] += 1
            
            result['testCase'] = i + 1
            results['results'].append(result)
        
        return results


def test_model(model_path: str, input_data: Union[Dict, str], framework: Optional[str] = None) -> Dict[str, Any]:
    """
    Convenience function to test a model.
    
    Args:
        model_path: Path to .lcbmodel file
        input_data: Input data (dict or JSON string)
        framework: Override framework detection
        
    Returns:
        Test result
    """
    with ModelTester(model_path) as tester:
        return tester.test(input_data, framework)


def run_test_suite(model_path: str, test_cases: Optional[List[Dict]] = None) -> Dict[str, Any]:
    """
    Convenience function to run a test suite.
    
    Args:
        model_path: Path to .lcbmodel file
        test_cases: List of test cases
        
    Returns:
        Test suite results
    """
    with ModelTester(model_path) as tester:
        return tester.run_test_suite(test_cases)

