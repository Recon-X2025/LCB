#!/bin/bash

# Edge Runtime Cold Start Benchmark
# Measures cold start time for function execution

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
RESULTS_DIR="$PROJECT_ROOT/benchmarks/results"
RESULTS_FILE="$RESULTS_DIR/edge-startup.json"

# Ensure results directory exists
mkdir -p "$RESULTS_DIR"

echo "Starting Edge Runtime Cold Start Benchmark..."
echo "Target: < 400ms cold start on local dev machine"
echo ""

# Change to backend directory
cd "$PROJECT_ROOT/backend"

# Test function code
TEST_CODE='
function handler(params) {
  return { 
    message: "Hello from edge runtime",
    timestamp: Date.now(),
    params: params
  };
}
handler;
'

# Create test function file
TEST_FUNC_FILE="/tmp/edge-benchmark-func.js"
cat > "$TEST_FUNC_FILE" << 'ENDOFFILE'
import { getMiniRuntime } from './src/edge/runtime/miniRuntime.js';

async function benchmark() {
  const runtime = getMiniRuntime({
    maxMemoryMB: 128,
    maxCPUPercent: 50,
    maxWorkers: 2,
    coldStartTimeout: 400
  });

  await runtime.initialize();

  const code = `
    function handler(params) {
      return { 
        message: "Hello from edge runtime",
        timestamp: Date.now(),
        params: params
      };
    }
    handler;
  `;

  const iterations = 10;
  const results = [];

  for (let i = 0; i < iterations; i++) {
    const startTime = process.hrtime.bigint();
    
    try {
      const result = await runtime.executeFunction(
        `benchmark-func-${i}`,
        code,
        { iteration: i }
      );
      
      const endTime = process.hrtime.bigint();
      const durationMs = Number(endTime - startTime) / 1000000;
      
      results.push({
        iteration: i,
        duration: durationMs,
        success: true,
        result: result
      });
    } catch (err) {
      const endTime = process.hrtime.bigint();
      const durationMs = Number(endTime - startTime) / 1000000;
      
      results.push({
        iteration: i,
        duration: durationMs,
        success: false,
        error: err.message
      });
    }

    // Small delay between iterations
    await new Promise(resolve => setTimeout(resolve, 50));
  }

  // Calculate statistics
  const successful = results.filter(r => r.success);
  const durations = successful.map(r => r.duration);
  
  const stats = {
    total: results.length,
    successful: successful.length,
    failed: results.length - successful.length,
    durations: durations,
    min: durations.length > 0 ? Math.min(...durations) : 0,
    max: durations.length > 0 ? Math.max(...durations) : 0,
    avg: durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0,
    median: durations.length > 0 ? durations.sort((a, b) => a - b)[Math.floor(durations.length / 2)] : 0,
    target: 400,
    meetsTarget: durations.length > 0 && durations.every(d => d < 400)
  };

  console.log(JSON.stringify(stats, null, 2));
  
  await runtime.cleanup();
}

benchmark().catch(err => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});
ENDOFFILE

# Run benchmark
echo "Running benchmark..."
BENCHMARK_OUTPUT=$(node "$TEST_FUNC_FILE" 2>&1)

# Parse results
if echo "$BENCHMARK_OUTPUT" | grep -q '"avg"'; then
  echo "$BENCHMARK_OUTPUT" > "$RESULTS_FILE"
  
  # Extract key metrics
  AVG=$(echo "$BENCHMARK_OUTPUT" | grep '"avg"' | head -1 | sed 's/.*"avg": *\([0-9.]*\).*/\1/')
  MIN=$(echo "$BENCHMARK_OUTPUT" | grep '"min"' | head -1 | sed 's/.*"min": *\([0-9.]*\).*/\1/')
  MAX=$(echo "$BENCHMARK_OUTPUT" | grep '"max"' | head -1 | sed 's/.*"max": *\([0-9.]*\).*/\1/')
  MEETS_TARGET=$(echo "$BENCHMARK_OUTPUT" | grep '"meetsTarget"' | head -1 | sed 's/.*"meetsTarget": *\([^,}]*\).*/\1/')
  
  echo ""
  echo "=== Benchmark Results ==="
  echo "Average cold start: ${AVG}ms"
  echo "Min cold start: ${MIN}ms"
  echo "Max cold start: ${MAX}ms"
  echo "Target: < 400ms"
  echo "Meets target: $MEETS_TARGET"
  echo ""
  echo "Results saved to: $RESULTS_FILE"
  
  if [ "$MEETS_TARGET" = "true" ]; then
    echo "✓ Benchmark PASSED"
    exit 0
  else
    echo "✗ Benchmark FAILED (some cold starts exceeded 400ms)"
    exit 1
  fi
else
  echo "Error: Failed to parse benchmark results"
  echo "$BENCHMARK_OUTPUT"
  exit 1
fi

