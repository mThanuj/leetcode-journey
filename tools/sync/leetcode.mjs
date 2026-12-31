import { LeetCodeError } from './client.mjs';

// VERIFIED against the live site on 2026-12-31 (smoke run): this query works and returns the
// keys id, titleSlug, statusDisplay, timestamp, lang. The list's statusDisplay is the verdict text.
export const SUBMISSION_LIST_QUERY = `query submissionList($offset: Int!, $limit: Int!) {
  submissionList(offset: $offset, limit: $limit) {
    hasNext
    submissions { id titleSlug statusDisplay timestamp lang }
  }
}`;

// VERIFIED 2026-12-31 (field-by-field probe): each field below exists on submissionDetails, and
// `$submissionId: Int!` is accepted for 10-digit ids. `lang` is an object here ({name}); the list
// returns it as a plain key. There is no verdict-text field, so statusDisplay stays from the list.
export const SUBMISSION_DETAILS_QUERY = `query submissionDetails($submissionId: Int!) {
  submissionDetails(submissionId: $submissionId) {
    code
    lang { name }
    runtime
    runtimeDisplay
    runtimePercentile
    memory
    memoryDisplay
    memoryPercentile
    statusCode
    runtimeError
    compileError
    lastTestcase
    codeOutput
    expectedOutput
    totalCorrect
    totalTestcases
  }
}`;

const DETAIL_FIELDS = [
  'runtime',
  'runtimeDisplay',
  'runtimePercentile',
  'memory',
  'memoryDisplay',
  'memoryPercentile',
  'statusCode',
  'runtimeError',
  'compileError',
  'lastTestcase',
  'codeOutput',
  'expectedOutput',
  'totalCorrect',
  'totalTestcases',
  'code',
];

// VERIFIED 2026-12-31 (field-by-field probe): every field below exists on question, and
// similarQuestions arrives as a JSON string. An array is handled too.
export const QUESTION_QUERY = `query questionMeta($titleSlug: String!) {
  question(titleSlug: $titleSlug) {
    questionFrontendId title titleSlug difficulty
    topicTags { name slug }
    similarQuestions
  }
}`;

const shapeError = (message, raw) => new LeetCodeError('shape', message, { raw });
const missing = (obj, fields) => fields.filter((f) => obj?.[f] === undefined);

export async function listSubmissions(client, { offset, limit }) {
  const data = await client.request('/graphql', {
    method: 'POST',
    body: { query: SUBMISSION_LIST_QUERY, variables: { offset, limit } },
  });
  const page = data?.data?.submissionList;
  const gone = missing(page, ['hasNext', 'submissions']);
  if (gone.length || !Array.isArray(page.submissions)) {
    throw shapeError(`submissionList: missing ${gone.join(', ') || 'submissions array'}`, data);
  }
  for (const [i, s] of page.submissions.entries()) {
    const g = missing(s, ['id', 'titleSlug', 'statusDisplay', 'timestamp']);
    if (g.length) throw shapeError(`submissions[${i}]: missing ${g.join(', ')}`, data);
  }
  return {
    hasNext: Boolean(page.hasNext),
    submissions: page.submissions.map((s) => ({
      id: String(s.id),
      titleSlug: s.titleSlug,
      statusDisplay: s.statusDisplay,
      timestamp: s.timestamp,
      lang: s.lang ?? null,
    })),
  };
}

// Finality and content both come from GraphQL submissionDetails.
// VERIFIED 2026-12-31: /submissions/detail/<id>/check/ answers {state: "PENDING"} for a finished
// submission (Wrong Answer, statusCode 11) once the short post-submit window has passed, so it is
// not a finality signal and is not called.
// VERIFIED 2026-12-31: a submission still being judged CAN carry a numeric statusCode (16, null runtime and
// memory), so this check alone is not enough. ingest.mjs also requires a verdict text from the list.
export async function submissionDetail(client, id) {
  const data = await client.request('/graphql', {
    method: 'POST',
    body: { query: SUBMISSION_DETAILS_QUERY, variables: { submissionId: Number(id) } },
  });
  const raw = data?.data?.submissionDetails;
  if (!raw || typeof raw !== 'object') throw shapeError(`detail ${id}: submissionDetails missing`, data);
  if (typeof raw.statusCode !== 'number') return { final: false };
  const detail = { id: String(id), lang: raw.lang?.name ?? null };
  for (const key of DETAIL_FIELDS) detail[key] = raw[key] ?? null;
  if (detail.code == null) throw shapeError(`detail ${id}: missing code`, data);
  return { final: true, detail };
}

export async function questionMeta(client, titleSlug) {
  const data = await client.request('/graphql', {
    method: 'POST',
    body: { query: QUESTION_QUERY, variables: { titleSlug } },
  });
  const q = data?.data?.question;
  const gone = missing(q, ['questionFrontendId', 'title', 'titleSlug', 'difficulty', 'topicTags']);
  if (gone.length || !Array.isArray(q.topicTags)) {
    throw shapeError(`question ${titleSlug}: missing ${gone.join(', ') || 'topicTags array'}`, data);
  }
  let similar;
  try {
    similar = typeof q.similarQuestions === 'string' ? JSON.parse(q.similarQuestions || '[]') : (q.similarQuestions ?? []);
  } catch {
    throw shapeError(`question ${titleSlug}: similarQuestions is not JSON`, data);
  }
  if (!Array.isArray(similar)) throw shapeError(`question ${titleSlug}: similarQuestions is not a list`, data);
  return {
    frontendId: String(q.questionFrontendId),
    title: q.title,
    titleSlug: q.titleSlug,
    difficulty: q.difficulty,
    topicTags: q.topicTags.map((t) => ({ name: t.name, slug: t.slug })),
    similarQuestions: similar.map((s) => ({ titleSlug: s.titleSlug, title: s.title, difficulty: s.difficulty })),
    fetchedAt: new Date().toISOString(),
  };
}
