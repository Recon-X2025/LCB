# Model Development Flow

## Overview

The Model Development Flow provides developer tools to test packaged models locally with mocked inputs. All testing happens locally without network access, enabling offline development and testing.

## Features

- **Local Testing**: Test models without network access
- **Mock Input Generation**: Automatically generate test inputs
- **Test Suites**: Run multiple test cases
- **Framework Support**: Works with PyTorch, TensorFlow, ONNX, and generic models
- **No Network Required**: All testing happens locally

## SDK Usage

### Basic Testing

```python
from localcloud.models import test_model

# Test with single input
result = test_model('my-model.lcbmodel', {'data': 'test'})

if result['success']:
    print(f"Output: {result['output']}")
else:
    print(f"Error: {result['error']}")
```

### Using ModelTester

```python
from localcloud.models import ModelTester

# Context manager (automatic cleanup)
with ModelTester('my-model.lcbmodel') as tester:
    # Test with input
    result = tester.test({'data': 'test'})
    print(result)
```

### Batch Testing

```python
from localcloud.models import ModelTester

with ModelTester('my-model.lcbmodel') as tester:
    # Generate mock inputs
    mock_inputs = tester.generate_mock_inputs(10)
    
    # Test all inputs
    results = tester.test_batch(mock_inputs)
    
    for result in results:
        if result['success']:
            print(f"✓ Test passed")
        else:
            print(f"✗ Test failed: {result['error']}")
```

### Test Suites

```python
from localcloud.models import run_test_suite

# Define test cases
test_cases = [
    {'input': {'data': 'test1'}, 'expected': {'output': 'result1'}},
    {'input': {'data': 'test2'}, 'expected': {'output': 'result2'}}
]

# Run test suite
results = run_test_suite('my-model.lcbmodel', test_cases)

print(f"Total: {results['total']}")
print(f"Passed: {results['passed']}")
print(f"Failed: {results['failed']}")
```

### Custom Mock Inputs

```python
from localcloud.models import ModelTester

with ModelTester('my-model.lcbmodel') as tester:
    # Custom template
    template = {
        'userId': 'user',
        'data': 'sample',
        'value': 0
    }
    
    # Generate mocks based on template
    mock_inputs = tester.generate_mock_inputs(5, template)
    
    for mock in mock_inputs:
        print(mock)
```

## CLI Usage

### Test with Single Input

```bash
# Test with JSON string
localcloud model test my-model.lcbmodel --input '{"data":"test"}'

# Test with input file
localcloud model test my-model.lcbmodel --input input.json

# Test with framework override
localcloud model test my-model.lcbmodel --input '{"data":"test"}' --framework pytorch
```

### Test with Mock Inputs

```bash
# Generate and test 10 mock inputs
localcloud model test my-model.lcbmodel --mock 10

# JSON output
localcloud model test my-model.lcbmodel --mock 5 --json
```

### Run Test Suite

```bash
# Test suite file (JSON)
localcloud model test my-model.lcbmodel --suite test-suite.json

# JSON output
localcloud model test my-model.lcbmodel --suite test-suite.json --json
```

### Test Suite File Format

`test-suite.json`:

```json
[
  {
    "input": {
      "data": "test1",
      "value": 1
    },
    "expected": {
      "output": "result1"
    }
  },
  {
    "input": {
      "data": "test2",
      "value": 2
    },
    "expected": null
  }
]
```

## Examples

### Example 1: Basic Testing

```python
from localcloud.models import test_model

result = test_model('model.lcbmodel', {
    'text': 'Hello, world!',
    'temperature': 0.7
})

print(f"Success: {result['success']}")
print(f"Output: {result['output']}")
print(f"Execution Time: {result.get('executionTime', 0)}ms")
```

### Example 2: Iterative Testing

```python
from localcloud.models import ModelTester

with ModelTester('model.lcbmodel') as tester:
    # Test different inputs
    inputs = [
        {'data': 'input1'},
        {'data': 'input2'},
        {'data': 'input3'}
    ]
    
    for input_data in inputs:
        result = tester.test(input_data)
        print(f"Input: {input_data}")
        print(f"Output: {result.get('output', 'N/A')}")
        print()
```

### Example 3: Validation Testing

```python
from localcloud.models import run_test_suite

test_cases = [
    {
        'input': {'text': 'positive'},
        'expected': {'sentiment': 'positive'}
    },
    {
        'input': {'text': 'negative'},
        'expected': {'sentiment': 'negative'}
    }
]

results = run_test_suite('sentiment-model.lcbmodel', test_cases)

for result in results['results']:
    if result['testPassed']:
        print(f"✓ Test {result['testCase']} passed")
    else:
        print(f"✗ Test {result['testCase']} failed")
        print(f"  Expected: {result.get('expected')}")
        print(f"  Got: {result.get('output')}")
```

### Example 4: Performance Testing

```python
from localcloud.models import ModelTester
import time

with ModelTester('model.lcbmodel') as tester:
    mock_inputs = tester.generate_mock_inputs(100)
    
    start_time = time.time()
    results = tester.test_batch(mock_inputs)
    total_time = time.time() - start_time
    
    successful = sum(1 for r in results if r['success'])
    avg_time = sum(r.get('executionTime', 0) for r in results) / len(results)
    
    print(f"Total tests: {len(results)}")
    print(f"Successful: {successful}")
    print(f"Total time: {total_time:.2f}s")
    print(f"Average execution time: {avg_time:.2f}ms")
```

## Framework Support

### PyTorch

```python
result = test_model('pytorch-model.lcbmodel', {'input': 'data'}, framework='pytorch')
```

The tester will:
1. Look for `.pt` or `.pth` files
2. Load model with `torch.load()`
3. Run inference (if model supports it)

### TensorFlow

```python
result = test_model('tf-model.lcbmodel', {'input': 'data'}, framework='tensorflow')
```

### ONNX

```python
result = test_model('onnx-model.lcbmodel', {'input': 'data'}, framework='onnx')
```

The tester will:
1. Look for `.onnx` files
2. Load with `onnxruntime.InferenceSession`
3. Run inference

### Generic

```python
result = test_model('generic-model.lcbmodel', {'input': 'data'})
```

For generic models, the tester will echo the input as output (for testing purposes).

## Test Results

### Single Test Result

```json
{
  "success": true,
  "input": {"data": "test"},
  "output": {"result": "output"},
  "framework": "pytorch",
  "executionTime": 123.45,
  "metadata": {
    "modelId": "my-model",
    "modelName": "My Model",
    "framework": "pytorch"
  }
}
```

### Batch Test Results

```json
{
  "total": 5,
  "successful": 4,
  "failed": 1,
  "results": [
    {
      "success": true,
      "input": {...},
      "output": {...}
    }
  ]
}
```

### Test Suite Results

```json
{
  "total": 3,
  "passed": 2,
  "failed": 1,
  "results": [
    {
      "testCase": 1,
      "success": true,
      "testPassed": true,
      "input": {...},
      "output": {...}
    }
  ]
}
```

## Best Practices

### 1. Use Test Suites

Define test suites for consistent testing:

```json
[
  {
    "input": {"text": "positive review"},
    "expected": {"sentiment": "positive"}
  }
]
```

### 2. Generate Mock Data

Use mock input generation for quick testing:

```python
mock_inputs = tester.generate_mock_inputs(10)
```

### 3. Test Edge Cases

Include edge cases in test suites:

```json
[
  {"input": {}, "expected": null},
  {"input": {"data": null}, "expected": null},
  {"input": {"data": ""}, "expected": null}
]
```

### 4. Performance Testing

Test with multiple inputs to measure performance:

```python
results = tester.test_batch(mock_inputs)
avg_time = sum(r['executionTime'] for r in results) / len(results)
```

### 5. Framework-Specific Testing

Test with framework-specific inputs:

```python
# PyTorch: tensor-like inputs
result = tester.test({'tensor': [1, 2, 3]}, framework='pytorch')

# ONNX: numpy-like inputs
result = tester.test({'array': [1, 2, 3]}, framework='onnx')
```

## Troubleshooting

### Issue: Model Not Loading

**Solution**: 
- Verify model package is valid
- Check framework is correct
- Ensure required libraries are installed

### Issue: Test Timeout

**Solution**: 
- Check model size
- Verify model is properly packaged
- Test with simpler inputs

### Issue: Framework Not Available

**Solution**: 
- Install required framework (PyTorch, TensorFlow, ONNX Runtime)
- Use generic framework for basic testing
- Override framework detection

### Issue: Mock Inputs Not Suitable

**Solution**: 
- Provide custom template
- Manually create test inputs
- Use test suite file

## Offline Development

### No Network Required

All testing happens locally:
- Model files are extracted locally
- No network calls are made
- No external services required

### Workflow

1. **Package Model**: `localcloud model package ./my-model`
2. **Test Locally**: `localcloud model test my-model.lcbmodel --mock 10`
3. **Iterate**: Modify model and re-test
4. **Validate**: Run test suite before deployment

### CI/CD Integration

```bash
# In CI/CD pipeline
localcloud model test model.lcbmodel --suite test-suite.json

# Exit code indicates success/failure
if [ $? -eq 0 ]; then
    echo "All tests passed"
else
    echo "Tests failed"
    exit 1
fi
```

## Additional Resources

- [Model Packaging](./PACKAGING.md)
- [Inference Runtime](./RUNTIME.md)
- [Model Policy](./POLICY.md)
- [Model Audit](./AUDIT.md)

---

**Note**: The development flow is designed for local testing only. No network access is required.

