const test = require('node:test');
const assert = require('node:assert');
const { queries, classify, startOfWeek } = require('../src/jira');

const TAG = '[COMMERCIAL_CAFFEINE]';
const issue = (key, summary, extra = {}) => ({ key, fields: { summary, status: { name: 'In Progress' }, ...extra } });

test('week starts on Sunday', () => {
  assert.strictEqual(startOfWeek(new Date(2026, 11, 5)).getDay(), 0); // Sat 5 Dec 2026 -> Sun 29 Nov
  assert.strictEqual(startOfWeek(new Date(2026, 11, 5)).getDate(), 29);
});

test('JQL requires epic and tag; rejects bad keys', () => {
  const q = queries({ epics: ['CC-39188'] }, new Date(2026, 11, 5));
  assert.match(q.open, /parent in \(CC-39188\) AND summary ~ "COMMERCIAL_CAFFEINE"/);
  assert.match(q.done, /resolutiondate >= "2026-11-29 00:00"/);
  assert.throws(() => queries({ epics: [] }));
  assert.throws(() => queries({ epics: ['CC-1) OR (project = X'] }));
});

test('classify re-checks exact tag, finds unresolved blockers, splits today/week', () => {
  const blocker = { type: { inward: 'is blocked by' }, inwardIssue: { key: 'CC-9', fields: { status: { statusCategory: { key: 'new' } } } } };
  const cleared = { type: { inward: 'is blocked by' }, inwardIssue: { key: 'CC-8', fields: { status: { statusCategory: { key: 'done' } } } } };
  const now = new Date(2026, 11, 5, 15, 0);
  const r = classify(
    [issue('CC-1', `${TAG} a`, { issuelinks: [blocker, cleared] }), issue('CC-2', 'no tag here')],
    [issue('CC-3', `${TAG} b`, { resolutiondate: new Date(2026, 11, 5, 9, 0).toISOString() }),
     issue('CC-4', `${TAG} c`, { resolutiondate: new Date(2026, 11, 1, 9, 0).toISOString() })],
    TAG, now);
  assert.deepStrictEqual(r.open.map((t) => t.key), ['CC-1']);
  assert.deepStrictEqual(r.blockers[0].blocked_by, ['CC-9']);
  assert.deepStrictEqual(r.done_today.map((t) => t.key), ['CC-3']);
  assert.strictEqual(r.done_week.length, 2);
});
