import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LeetCodeError } from '../client.mjs';
import { submissionDetail } from '../leetcode.mjs';

// Stub client: no sockets. /check/ answers PENDING, as the live site does for finished submissions
// outside the short post-submit window. GraphQL answers with the given body.
function stubClient(graphql) {
  const calls = [];
  return {
    calls,
    async request(path, opts) {
      calls.push({ path, opts });
      return path.startsWith('/submissions/detail/') ? { state: 'PENDING' } : graphql;
    },
  };
}

const GOOD = {
  data: {
    submissionDetails: {
      code: 'class Solution {}',
      lang: { name: 'java' },
      runtime: 4,
      runtimeDisplay: '4 ms',
      runtimePercentile: null,
      memory: 4000,
      memoryDisplay: '4 MB',
      memoryPercentile: null,
      statusCode: 11,
      runtimeError: null,
      compileError: null,
      lastTestcase: '[2,7,11,15]\n9',
      codeOutput: '[-1,-1]',
      expectedOutput: '[0,1]',
      totalCorrect: 0,
      totalTestcases: 63,
    },
  },
};

test('finality and content both come from GraphQL; /check/ is never called', async () => {
  const client = stubClient(GOOD);
  const r = await submissionDetail(client, '2228746397');
  assert.equal(r.final, true);
  assert.equal(r.detail.id, '2228746397');
  assert.equal(r.detail.code, 'class Solution {}');
  assert.equal(r.detail.lang, 'java');
  assert.equal(r.detail.statusCode, 11);
  assert.equal(r.detail.lastTestcase, '[2,7,11,15]\n9');
  assert.equal('statusDisplay' in r.detail, false, 'the verdict text comes from the list item, not the detail');

  assert.equal(client.calls.length, 1);
  assert.equal(client.calls[0].path, '/graphql');
  assert.deepEqual(client.calls[0].opts.body.variables, { submissionId: 2228746397 });
  assert.match(client.calls[0].opts.body.query, /\$submissionId: Int!/);
});

test('a submission without a numeric statusCode is not final yet', async () => {
  const client = stubClient({ data: { submissionDetails: { statusCode: null, code: null } } });
  assert.deepEqual(await submissionDetail(client, '9'), { final: false });
});

test('a null submissionDetails is a shape error that keeps the raw response', async () => {
  const graphql = { data: { submissionDetails: null } };
  await assert.rejects(
    submissionDetail(stubClient(graphql), '9'),
    (e) => e instanceof LeetCodeError && e.kind === 'shape' && e.raw === graphql,
  );
});

test('GraphQL errors are a shape error that keeps the raw response', async () => {
  const graphql = { errors: [{ message: 'Cannot query field "nope"' }] };
  await assert.rejects(
    submissionDetail(stubClient(graphql), '9'),
    (e) => e.kind === 'shape' && e.raw.errors[0].message.includes('nope'),
  );
});

test('a final detail without code is a shape error', async () => {
  const graphql = { data: { submissionDetails: { statusCode: 11, lang: { name: 'java' }, runtime: 4 } } };
  await assert.rejects(submissionDetail(stubClient(graphql), '9'), (e) => e.kind === 'shape' && /missing code/.test(e.message));
});
