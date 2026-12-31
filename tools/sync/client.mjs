export class LeetCodeError extends Error {
  constructor(kind, message, { status = null, raw = null } = {}) {
    super(message);
    this.name = 'LeetCodeError';
    this.kind = kind; // auth | blocked | rate_limit | server | network | shape
    this.status = status;
    this.raw = raw;
  }
}

export function createThrottle(minIntervalMs, { now = Date.now, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let last = -Infinity;
  return async function wait() {
    const elapsed = now() - last;
    if (elapsed < minIntervalMs) await sleep(minIntervalMs - elapsed);
    last = now();
  };
}

// UNVERIFIED: how an expired cookie presents. 401 = auth; 403 = blocked (bot challenge).
// Confirm in the live smoke test (Task 16).
export function classify(status) {
  if (status === 401) return 'auth';
  if (status === 403) return 'blocked';
  if (status === 429) return 'rate_limit';
  if (status >= 500) return 'server';
  return null;
}

export function createClient({
  baseUrl,
  cookies,
  fetchImpl = fetch,
  throttle = createThrottle(1000),
  userAgent = 'leetcode-journey-sync/1',
}) {
  const cookieHeader = `LEETCODE_SESSION=${cookies.LEETCODE_SESSION}; csrftoken=${cookies.CSRFTOKEN}`;
  return {
    async request(path, { method = 'GET', body } = {}) {
      await throttle();
      const headers = {
        Cookie: cookieHeader,
        'x-csrftoken': cookies.CSRFTOKEN,
        'User-Agent': userAgent,
        Accept: 'application/json',
      };
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      let res;
      try {
        res = await fetchImpl(new URL(path, baseUrl), {
          method,
          headers,
          body: body === undefined ? undefined : JSON.stringify(body),
        });
      } catch (err) {
        throw new LeetCodeError('network', `network error on ${path}: ${err.cause?.code ?? err.name}`);
      }
      const kind = classify(res.status);
      if (kind) throw new LeetCodeError(kind, `HTTP ${res.status} on ${path}`, { status: res.status });
      const text = await res.text();
      try {
        return JSON.parse(text);
      } catch {
        throw new LeetCodeError('shape', `non-JSON response on ${path}`, { status: res.status, raw: text });
      }
    },
  };
}
