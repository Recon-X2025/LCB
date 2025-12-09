// k6 Performance Test: Function Invocation
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE_URL = __ENV.API_URL || 'http://localhost:3001/api';
const ERROR_RATE = new Rate('errors');
const INVOKE_TIME = new Trend('invoke_time');

export const options = {
  stages: [
    { duration: '30s', target: 10 },
    { duration: '1m', target: 30 },
    { duration: '1m', target: 60 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    'http_req_duration': ['p(95)<1000'],
    'errors': ['rate<0.02'],
  },
};

export function setup() {
  // Deploy test function
  const functionName = `perf-test-fn-${Date.now()}`;
  const functionCode = `
module.exports = async function(event, context) {
    return {
        statusCode: 200,
        body: {
            message: 'Hello from performance test',
            input: event,
            timestamp: Date.now()
        }
    };
};
`;
  
  const deployPayload = JSON.stringify({
    name: functionName,
    runtime: 'nodejs',
    code: functionCode,
    handler: 'index',
  });
  
  const deployRes = http.post(`${BASE_URL}/functions`, deployPayload, {
    headers: { 'Content-Type': 'application/json' },
  });
  
  if (deployRes.status !== 200 && deployRes.status !== 201) {
    throw new Error(`Function deployment failed: ${deployRes.status}`);
  }
  
  // Wait for deployment
  sleep(3);
  
  return { functionName };
}

export default function (data) {
  const payload = JSON.stringify({
    payload: {
      test: 'data',
      timestamp: Date.now(),
    },
  });
  
  const startTime = Date.now();
  
  const res = http.post(
    `${BASE_URL}/functions/${data.functionName}/invoke`,
    payload,
    {
      headers: { 'Content-Type': 'application/json' },
    }
  );
  
  const duration = Date.now() - startTime;
  INVOKE_TIME.add(duration);
  
  const success = check(res, {
    'status is 200': (r) => r.status === 200,
    'response has body': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.body !== undefined || body.output !== undefined;
      } catch {
        return false;
      }
    },
  });
  
  ERROR_RATE.add(!success);
  sleep(0.5);
}

export function teardown(data) {
  // Cleanup function
  http.del(`${BASE_URL}/functions/${data.functionName}`, null, {
    headers: { 'Content-Type': 'application/json' },
  });
}

