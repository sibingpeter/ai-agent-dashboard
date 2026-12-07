const test = require('node:test');
const assert = require('node:assert/strict');
const { timeline } = require('../src/timeline');

test('timeline returns retained state changes without private payloads', () => {
  const records = [
    { agent_id: 'a', state: 'running', ts: 1, reason: 'private' },
    { agent_id: 'a', state: 'waiting', ts: 2, reason: 'secret', prompt: 'secret' },
    { agent_id: 'a', state: 'waiting', ts: 3 },
    { agent_id: 'a', state: 'running', ts: 4 },
    { agent_id: 'b', cost: 10, ts: 5 },
  ];
  const input = records.map(JSON.stringify).join('\n') + '\ninvalid';
  assert.deepEqual(timeline(input, 2), [
    { agent_id: 'a', state: 'running', ts: 4 },
    { agent_id: 'a', state: 'waiting', ts: 2 },
  ]);
});

test('timeline bounds results to the 200 most recent transitions', () => {
  const input = Array.from({ length: 250 }, (_, i) => JSON.stringify({
    agent_id: String(i), state: 'running', ts: i + 1,
  })).join('\n');
  const result = timeline(input, 0);
  assert.equal(result.length, 200);
  assert.equal(result[0].ts, 250);
  assert.equal(result[199].ts, 51);
});

test('timeline follows state logic for obsolete and delayed notifications', () => {
  const input = [
    { agent_id: 'a', state: 'running', ts: 1 },
    { agent_id: 'a', state: 'waiting', reason: 'idle, waiting for input', ts: 2 },
    { agent_id: 'a', state: 'ended', ts: 3 },
    { agent_id: 'a', state: 'waiting', permission_phase: 'notification', ts: 4 },
  ].map(JSON.stringify).join('\n');
  assert.deepEqual(timeline(input, 0), [
    { agent_id: 'a', state: 'ended', ts: 3 },
    { agent_id: 'a', state: 'running', ts: 1 },
  ]);
});

test('incremental timeline matches a replay of the same log', () => {
  const { createTimeline, addTimelineEvent, recentTransitions } = require('../src/timeline');
  const { sanitizeEvent } = require('../src/event');
  const records = [
    { agent_id: 'a', state: 'running', ts: 1 },
    { agent_id: 'b', state: 'waiting', permission_phase: 'request', ts: 2 },
    { agent_id: 'b', state: 'running', permission_phase: 'resolved', ts: 3 },
    { agent_id: 'b', state: 'waiting', permission_phase: 'notification', ts: 4 },
    { agent_id: 'a', cost: 1, ts: 5 },
    { agent_id: 'a', state: 'ended', ts: 6 },
  ];
  const history = createTimeline();
  for (const record of records) addTimelineEvent(history, sanitizeEvent(record), 0);
  const expected = timeline(records.map(JSON.stringify).join('\n'), 0);
  assert.deepEqual(recentTransitions(history), expected);
  assert.deepEqual(recentTransitions(history), expected, 'reading does not reorder the stored history');
});
