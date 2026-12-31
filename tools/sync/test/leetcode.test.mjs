import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LeetCodeError } from '../client.mjs';
import { listSubmissions, questionMeta, submissionDetail } from '../leetcode.mjs';
import { startFakeLeetCode } from './support/fake-leetcode.mjs';
import { clientFor, finalDetail, makeSubmissions, PENDING_DETAIL, QUESTION } from './support/common.mjs';

test('listSubmissions returns items and hasNext', async () => {
  const fake = await startFakeLeetCode({ submissions: makeSubmissions(3) });
  try {
    const page = await listSubmissions(clientFor(fake), { offset: 0, limit: 2 });
    assert.equal(page.hasNext, true);
    assert.deepEqual(page.submissions.map((s) => s.id), ['3', '2']);
  } finally {
    await fake.close();
  }
});

test('submissionDetail reports a pending submission as not final', async () => {
  const fake = await startFakeLeetCode({ details: { 9: [PENDING_DETAIL] } });
  try {
    assert.deepEqual(await submissionDetail(clientFor(fake), '9'), { final: false });
  } finally {
    await fake.close();
  }
});

test('submissionDetail reads finality and content from GraphQL and never calls /check/', async () => {
  const fake = await startFakeLeetCode({ details: { 9: [finalDetail('9')] } });
  try {
    const r = await submissionDetail(clientFor(fake), '9');
    assert.equal(r.final, true);
    assert.equal(r.detail.id, '9');
    assert.equal(r.detail.lang, 'java');
    assert.match(r.detail.code, /class Solution/);
    assert.equal('statusDisplay' in r.detail, false);
    assert.equal(fake.checkRequests(), 0);
  } finally {
    await fake.close();
  }
});

test('a final detail without code is a shape error that keeps the raw body', async () => {
  const fake = await startFakeLeetCode({ details: { 9: [{ statusCode: 11, lang: { name: 'java' } }] } });
  try {
    await assert.rejects(
      submissionDetail(clientFor(fake), '9'),
      (e) => e instanceof LeetCodeError && e.kind === 'shape' && e.raw.data.submissionDetails.lang.name === 'java',
    );
  } finally {
    await fake.close();
  }
});

test('questionMeta parses similarQuestions sent as a JSON string', async () => {
  const similar = '[{"titleSlug":"three-sum","title":"3Sum","difficulty":"Medium"}]';
  const fake = await startFakeLeetCode({ questions: { 'two-sum': { ...QUESTION, similarQuestions: similar } } });
  try {
    const meta = await questionMeta(clientFor(fake), 'two-sum');
    assert.equal(meta.frontendId, '1');
    assert.deepEqual(meta.similarQuestions, [{ titleSlug: 'three-sum', title: '3Sum', difficulty: 'Medium' }]);
    assert.deepEqual(meta.topicTags.map((t) => t.slug), ['array', 'hash-table']);
  } finally {
    await fake.close();
  }
});

test('a missing question is a shape error', async () => {
  const fake = await startFakeLeetCode({ questions: {} });
  try {
    await assert.rejects(questionMeta(clientFor(fake), 'nope'), (e) => e.kind === 'shape');
  } finally {
    await fake.close();
  }
});
