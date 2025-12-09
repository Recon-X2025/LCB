// k6 Performance Test: KV Read Operations
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE_URL = __ENV.API_URL || 'http://localhost:3001/api';
const ERROR_RATE = new Rate('errors');
const KV_READ_TIME = new Trend('kv_read_time');

export const options = {
  stages: [
    { duration: '30s', target: 10 },
    { duration: '1m', target: 50 },
    { duration: '1m', target: 100 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    'http_req_duration': ['p(95)<200'],
    'errors': ['rate<0.01'],
  },
};

export function setup() {
  // Create test keys
  const keys = [];
  for (let i = 0; i < 100; i++) {
    const key = `perf-test-${i}`;
    const payload = JSON.stringify({ value: { data: `test-data-${i}` } });
    const res = http.post(`${BASE_URL}/kv-store/${key}`, payload, {
      headers: { 'Content-Type': 'application/json' },
    });
    if (res.status === 200 || res.status === 201) {
      keys.push(key);
    }
  }
  return { keys };
}

export default function (data) {
  const key = data.keys[Math.floor(Math.random() * data.keys.length)];
  const startTime = Date.now();
  
  const res = http.get(`${BASE_URL}/kv-store/${key}`, {
    headers: { 'Content-Type': 'application/json' },
  });
  
  const duration = Date.now() - startTime;
  KV_READ_TIME.add(duration);
  
  const success = check(res, {
    'status is 200': (r) => r.status === 200,
    'response has value': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.value !== undefined;
      } catch {
        return false;
      }
    },
  });
  
  ERROR_RATE.add(!success);
  sleep(0.1);
}

export function teardown(data) {
  // Cleanup test keys
  for (const key of data.keys) {
    http.del(`${BASE_URL}/kv-store/${key}`, null, {
      headers: { 'Content-Type': 'application/json' },
    });
  }
}

