// k6 Performance Test: File Upload Operations
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const BASE_URL = __ENV.API_URL || 'http://localhost:3001/api';
const ERROR_RATE = new Rate('errors');
const UPLOAD_TIME = new Trend('upload_time');

export const options = {
  stages: [
    { duration: '30s', target: 5 },
    { duration: '1m', target: 20 },
    { duration: '1m', target: 50 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    'http_req_duration': ['p(95)<5000'],
    'errors': ['rate<0.05'],
  },
};

// Generate test file content (100KB)
function generateFileContent(size = 100 * 1024) {
  return 'X'.repeat(size);
}

export default function () {
  const filename = `perf-test-${Date.now()}-${Math.random().toString(36).substr(2, 9)}.txt`;
  const content = generateFileContent();
  
  const startTime = Date.now();
  
  // Create multipart form data
  const formData = {
    file: http.file(content, filename, 'text/plain'),
  };
  
  const res = http.post(`${BASE_URL}/files/upload`, formData);
  
  const duration = Date.now() - startTime;
  UPLOAD_TIME.add(duration);
  
  const success = check(res, {
    'status is 200 or 201': (r) => r.status === 200 || r.status === 201,
    'response has file ID': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.id !== undefined || body.path !== undefined;
      } catch {
        return false;
      }
    },
  });
  
  ERROR_RATE.add(!success);
  sleep(1);
}

