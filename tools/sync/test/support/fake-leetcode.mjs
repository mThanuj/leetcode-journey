import http from 'node:http';

// A final GraphQL submissionDetails body, matching the verified live shape.
export function finalDetailBody(id) {
  return {
    code: `class Solution { /* ${id} */ }`,
    lang: { name: 'java' },
    runtime: 1,
    runtimeDisplay: '1 ms',
    runtimePercentile: null,
    memory: 40000,
    memoryDisplay: '40 MB',
    memoryPercentile: null,
    statusCode: 10,
    runtimeError: null,
    compileError: null,
    lastTestcase: null,
    codeOutput: null,
    expectedOutput: null,
    totalCorrect: 63,
    totalTestcases: 63,
  };
}

// Shapes mirror the verified live API. The pending body ({statusCode: null}) is UNVERIFIED.
// There is no /check/ route: the poller must not call it.
export async function startFakeLeetCode({
  submissions = [], // newest first: {id, titleSlug, statusDisplay, timestamp}
  details = {}, // id -> array of GraphQL submissionDetails bodies served in order; the last repeats
  questions = {}, // titleSlug -> raw question meta
  validSession = 'good-session',
  brokenList = false, // return a malformed submissionList
} = {}) {
  const requests = [];
  const failNext = []; // statuses to return for the next requests, in order
  const detailCalls = {};

  const server = http.createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    requests.push({
      method: req.method,
      path: req.url,
      body,
      cookie: req.headers.cookie ?? '',
      csrf: req.headers['x-csrftoken'] ?? '',
      ua: req.headers['user-agent'] ?? '',
    });
    const send = (status, obj) => {
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(obj));
    };

    const scripted = failNext.shift();
    if (scripted) return send(scripted, { error: 'scripted failure' });
    if (!(req.headers.cookie ?? '').includes(`LEETCODE_SESSION=${validSession}`)) {
      return send(401, { error: 'not logged in' });
    }

    if (req.method === 'POST' && req.url === '/graphql') {
      const { query, variables = {} } = JSON.parse(body || '{}');
      if (query.includes('submissionList')) {
        if (brokenList) return send(200, { data: {} });
        const { offset = 0, limit = 20 } = variables;
        const slice = submissions.slice(offset, offset + limit);
        return send(200, {
          data: { submissionList: { hasNext: offset + limit < submissions.length, submissions: slice } },
        });
      }
      if (query.includes('submissionDetails(')) {
        const id = String(variables.submissionId);
        const seq = details[id];
        if (!seq) return send(200, { data: { submissionDetails: finalDetailBody(id) } });
        const n = detailCalls[id] ?? 0;
        detailCalls[id] = n + 1;
        return send(200, { data: { submissionDetails: seq[Math.min(n, seq.length - 1)] } });
      }
      if (query.includes('question(')) {
        return send(200, { data: { question: questions[variables.titleSlug] ?? null } });
      }
      return send(400, { error: 'unknown query' });
    }
    return send(404, { error: 'no route' });
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    requests,
    failNext,
    detailRequests: () => requests.filter((r) => r.body.includes('submissionDetails(')).length,
    checkRequests: () => requests.filter((r) => r.path.includes('/check/')).length,
    close: () => new Promise((r) => server.close(r)),
  };
}
