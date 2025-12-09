# Inference Runtime

## Overview

The Inference Runtime provides a pluggable local inference system that executes packaged models via subprocess wrappers. It enforces strict CPU/memory limits and usage limit policies to ensure safe, isolated model execution.

## Features

- **Pluggable Backends**: Support for multiple inference backends (currently Python only)
- **Resource Limits**: Enforces CPU, memory, and timeout limits
- **Sandbox Isolation**: Each inference runs in an isolated sandbox
- **Rate Limiting**: Strict rate limits to prevent abuse
- **Deterministic Errors**: Clear error messages on limit breaches

## Architecture

### Components

1. **InferenceRunner**: Main runtime that manages model execution
2. **Backends**: Pluggable execution backends (Python subprocess)
3. **Sandbox Manager**: Creates and manages isolated execution environments
4. **Resource Enforcer**: Applies CPU, memory, and timeout limits
5. **Rate Limiter**: Enforces usage limits per tenant

### Execution Flow

```
1. Request received → Rate limit check
2. Model lookup → Extract model package
3. Sandbox creation → Isolated environment
4. Resource limits applied → CPU/memory/timeout
5. Backend execution → Python subprocess
6. Result collection → Parse output
7. Sandbox cleanup → Remove temporary files
```

## API

### POST /api/inference/run

Run inference on a packaged model.

**Authentication**: Required

**Rate Limit**: 10 requests per minute per client

**Request Body:**

```json
{
  "modelId": "my-model",
  "input": {
    "data": "input data"
  },
  "options": {
    "backend": "python",
    "limits": {
      "cpuPercent": 50,
      "memoryMB": 512,
      "timeout": 30000
    }
  }
}
```

**Response:**

```json
{
  "success": true,
  "result": {
    "output": "inference result"
  },
  "metadata": {
    "modelId": "my-model",
    "executionTime": 1234,
    "backend": "python"
  }
}
```

**Error Response (Resource Limit):**

```json
{
  "success": false,
  "error": "RESOURCE_LIMIT_EXCEEDED: Memory limit exceeded",
  "type": "RESOURCE_LIMIT_EXCEEDED"
}
```

**Rate Limit Response (429):**

```json
{
  "success": false,
  "error": "RESOURCE_LIMIT_EXCEEDED: Rate limit exceeded. Maximum 10 requests per minute.",
  "rateLimit": {
    "limit": 10,
    "remaining": 0,
    "resetTime": "2024-01-01T00:01:00Z"
  }
}
```

**Headers:**

- `X-RateLimit-Limit`: Maximum requests per window
- `X-RateLimit-Remaining`: Remaining requests in current window
- `X-RateLimit-Reset`: When the rate limit window resets

### GET /api/inference/status

Get inference runtime status.

**Authentication**: Required

**Response:**

```json
{
  "success": true,
  "status": {
    "activeExecutions": 2,
    "maxConcurrent": 5,
    "backends": ["python"]
  }
}
```

## Resource Limits

### Default Limits

- **CPU**: 50% of available CPU
- **Memory**: 512 MB
- **Timeout**: 30 seconds
- **Concurrent Executions**: 5

### Usage Limits

- **Per Minute**: 60 requests
- **Per Hour**: 1000 requests
- **Per Day**: 10000 requests

### Custom Limits

You can override default limits per request:

```json
{
  "modelId": "my-model",
  "input": {...},
  "options": {
    "limits": {
      "cpuPercent": 25,
      "memoryMB": 256,
      "timeout": 10000
    }
  }
}
```

## Error Handling

### Resource Limit Errors

All resource limit breaches return deterministic errors with the prefix `RESOURCE_LIMIT_EXCEEDED`:

- **Memory Limit**: `RESOURCE_LIMIT_EXCEEDED: Memory limit exceeded`
- **CPU Limit**: `RESOURCE_LIMIT_EXCEEDED: CPU limit exceeded`
- **Timeout**: `RESOURCE_LIMIT_EXCEEDED: Inference timeout`
- **Concurrent Limit**: `RESOURCE_LIMIT_EXCEEDED: Maximum concurrent inferences reached`
- **Rate Limit**: `RESOURCE_LIMIT_EXCEEDED: Rate limit exceeded`

### Error Types

1. **RESOURCE_LIMIT_EXCEEDED**: Resource or rate limit breached
2. **Model Not Found**: Model package not found
3. **Backend Error**: Backend execution failed
4. **Invalid Input**: Input validation failed

## Sandbox Isolation

### Isolation Features

- **Separate Directory**: Each execution runs in its own directory
- **Temporary Files**: All files are cleaned up after execution
- **Resource Limits**: CPU and memory limits enforced per process
- **Timeout Protection**: Processes are killed if they exceed timeout

### Sandbox Structure

```
sandbox/
├── {execution-id}/
│   ├── model/          # Extracted model files
│   ├── input.json       # Input data
│   ├── output.json      # Output data
│   └── inference.py     # Inference script
```

## Backends

### Python Backend

The Python backend executes models using Python 3 subprocess.

**Supported Frameworks:**

- **PyTorch**: `.pt`, `.pth` files
- **TensorFlow**: `.pb`, `.h5` files
- **ONNX**: `.onnx` files
- **Generic**: Any model format

**Requirements:**

- Python 3.6+
- Required ML libraries (PyTorch, TensorFlow, ONNX Runtime) installed

**Execution:**

1. Extract model package
2. Load model based on framework
3. Run inference with input data
4. Return results

### Adding Custom Backends

You can register custom backends:

```javascript
const runner = getInferenceRunner();
runner.registerBackend('custom', {
  name: 'custom',
  execute: async (modelPath, input, limits, sandboxDir) => {
    // Custom execution logic
    return { result: 'output' };
  }
});
```

## Security

### Isolation

- Each inference runs in a separate subprocess
- Sandbox directories are isolated
- Resource limits prevent resource exhaustion
- Timeout prevents hanging processes

### Rate Limiting

- Strict per-client rate limits
- Per-tenant usage tracking
- Automatic rate limit headers
- Clear error messages

### Input Validation

- Input is validated before execution
- Model packages are verified
- Sandbox paths are sanitized

## Usage Examples

### Basic Inference

```bash
curl -X POST http://localhost:3001/api/inference/run \
  -H "Content-Type: application/json" \
  -H "Cookie: session=..." \
  -d '{
    "modelId": "my-model",
    "input": {"data": "test"}
  }'
```

### With Custom Limits

```bash
curl -X POST http://localhost:3001/api/inference/run \
  -H "Content-Type: application/json" \
  -H "Cookie: session=..." \
  -d '{
    "modelId": "my-model",
    "input": {"data": "test"},
    "options": {
      "limits": {
        "memoryMB": 256,
        "timeout": 10000
      }
    }
  }'
```

### Check Status

```bash
curl http://localhost:3001/api/inference/status \
  -H "Cookie: session=..."
```

## Configuration

### Runtime Configuration

```javascript
const runner = getInferenceRunner({
  modelsPath: './data/models',
  sandboxPath: './data/inference-sandbox',
  maxConcurrent: 5,
  defaultLimits: {
    cpuPercent: 50,
    memoryMB: 512,
    timeout: 30000
  },
  usageLimits: {
    maxRequestsPerMinute: 60,
    maxRequestsPerHour: 1000,
    maxRequestsPerDay: 10000
  }
});
```

### Environment Variables

- `INFERENCE_MODELS_PATH`: Path to models directory
- `INFERENCE_SANDBOX_PATH`: Path to sandbox directory
- `INFERENCE_MAX_CONCURRENT`: Maximum concurrent executions
- `INFERENCE_DEFAULT_MEMORY_MB`: Default memory limit (MB)
- `INFERENCE_DEFAULT_TIMEOUT_MS`: Default timeout (ms)

## Troubleshooting

### Error: "RESOURCE_LIMIT_EXCEEDED: Maximum concurrent inferences reached"

**Solution**: Reduce concurrent requests or increase `maxConcurrent` limit.

### Error: "RESOURCE_LIMIT_EXCEEDED: Memory limit exceeded"

**Solution**: 
- Reduce model size
- Increase memory limit in options
- Optimize model for lower memory usage

### Error: "RESOURCE_LIMIT_EXCEEDED: Rate limit exceeded"

**Solution**: 
- Wait for rate limit window to reset
- Reduce request frequency
- Check rate limit headers for reset time

### Error: "Model 'X' not found"

**Solution**: 
- Ensure model is packaged as `.lcbmodel`
- Check model path is correct
- Verify model file exists

### Error: "Backend 'X' not found"

**Solution**: 
- Use supported backend (currently: `python`)
- Register custom backend if needed
- Check backend is properly initialized

## Best Practices

### 1. Resource Limits

- Set appropriate limits based on model requirements
- Monitor resource usage
- Adjust limits based on actual usage

### 2. Rate Limiting

- Implement client-side rate limiting
- Handle rate limit errors gracefully
- Use exponential backoff on rate limit errors

### 3. Error Handling

- Always check for `RESOURCE_LIMIT_EXCEEDED` errors
- Handle rate limit errors with retry logic
- Log errors for debugging

### 4. Model Optimization

- Use quantized models when possible
- Optimize model size
- Test models before deployment

### 5. Monitoring

- Monitor active executions
- Track resource usage
- Alert on limit breaches

## Performance

### Optimization Tips

1. **Model Caching**: Cache extracted models when possible
2. **Connection Pooling**: Reuse connections
3. **Batch Processing**: Process multiple inputs in one request (if supported)
4. **Resource Tuning**: Adjust limits based on workload

### Benchmarks

Typical performance characteristics:

- **Cold Start**: 1-2 seconds (model extraction + loading)
- **Warm Execution**: 100-500ms (depending on model)
- **Memory Overhead**: ~50-100 MB per execution
- **CPU Usage**: Varies by model complexity

## Limitations

### Current Limitations

1. **Python Backend Only**: Only Python subprocess backend is implemented
2. **No GPU Support**: CPU-only execution
3. **Limited Framework Support**: Basic support for PyTorch, TensorFlow, ONNX
4. **No Model Caching**: Models are extracted for each execution
5. **No Batch Processing**: One input per request

### Future Enhancements

- GPU support
- Model caching
- Batch processing
- Additional backends (Node.js, Go, etc.)
- Model versioning
- Execution history

## Additional Resources

- [Model Packaging Guide](./PACKAGING.md)
- [API Documentation](../api/README.md)
- [Security Best Practices](../SECURITY.md)

---

**Note**: This runtime is designed for local inference only. It does not provide model training, remote model hosting, or model distribution capabilities.

