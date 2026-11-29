/**
 * Small fetch wrapper for Node-based benchmarks.
 * Node's fetch does not implement browser cookie-jar behavior for credentials: include.
 */
export async function apiFetch(url, options = {}) {
  const headers = new Headers(options.headers || {});
  const cookie = process.env.BENCHMARK_SESSION_COOKIE;
  if (cookie) headers.set('cookie', cookie);

  const response = await fetch(url, { ...options, headers });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} for ${url}`);
  }
  return response;
}
