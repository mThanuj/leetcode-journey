import { QUESTION } from './common.mjs';

// In-process stand-in for the HTTP client (the sandbox blocks the fake HTTP server).
// `state.list` and `state.details` are read on every call, so a test can change them between polls.
// A details value is either one body or an array of bodies returned in order (the last one repeats).
export function fakeClient(state) {
  const calls = { detail: [] };
  const served = {};
  return {
    calls,
    async request(_path, { body } = {}) {
      const { query, variables = {} } = body;
      if (query.includes('submissionList')) {
        const { offset = 0, limit = 20 } = variables;
        const submissions = state.list.slice(offset, offset + limit);
        return { data: { submissionList: { hasNext: offset + limit < state.list.length, submissions } } };
      }
      if (query.includes('submissionDetails(')) {
        const id = String(variables.submissionId);
        calls.detail.push(id);
        const value = state.details[id];
        const seq = Array.isArray(value) ? value : [value];
        const n = served[id] ?? 0;
        served[id] = n + 1;
        return { data: { submissionDetails: seq[Math.min(n, seq.length - 1)] } };
      }
      if (query.includes('question(')) return { data: { question: QUESTION } };
      throw new Error(`unexpected query: ${query.slice(0, 40)}`);
    },
  };
}
