const test = require('node:test');
const assert = require('node:assert');
const { applyActivity, derive, STALL_MS } = require('../src/state');

const now = 1_000_000_000;
const a = (state, age) => ({ state, last_ts: now - age });

test('running silent past 10 min is stalled', () => {
  assert.strictEqual(derive(a('running', STALL_MS + 1), now), 'stalled');
});
test('running within 10 min stays running', () => {
  assert.strictEqual(derive(a('running', STALL_MS - 1), now), 'running');
});
test('waiting/blocked/reporting are never stalled', () => {
  for (const s of ['waiting', 'blocked', 'reporting', 'failed', 'ended'])
    assert.strictEqual(derive(a(s, STALL_MS * 10), now), s);
});

test('a usage update does not keep a silent running session alive', () => {
  const agent = {};
  applyActivity(agent, { state: 'running', ts: now });
  applyActivity(agent, { cost: 0.01, ts: now + STALL_MS + 1 });
  assert.strictEqual(derive(agent, now + STALL_MS + 1), 'stalled');
});

test('only the session waiting for permission needs attention, and close preserves its outcome', () => {
  const first = {};
  const second = {};
  applyActivity(first, { state: 'waiting', reason: 'permission request', ts: now });
  applyActivity(second, { state: 'running', ts: now });
  assert.strictEqual(derive(first, now), 'waiting');
  assert.strictEqual(derive(second, now), 'running');
  applyActivity(first, { state: 'running', ts: now + 1 });
  assert.strictEqual(first.reason, '');
  applyActivity(first, { state: 'reporting', reason: 'Finished', turn_finished: true, ts: now + 2 });
  applyActivity(first, { state: 'ended', reason: 'other', ts: now + 3 });
  assert.strictEqual(first.state, 'ended');
  assert.deepStrictEqual(first.last_outcome, { state: 'reporting', reason: 'Finished', ts: now + 2 });
});

test('a repeated permission wait receives a new transition time', () => {
  const agent = {};
  applyActivity(agent, { state: 'waiting', reason: 'permission request', ts: now });
  applyActivity(agent, { state: 'running', ts: now + 1 });
  applyActivity(agent, { state: 'waiting', reason: 'permission request', ts: now + 2 });
  assert.strictEqual(agent.state_since, now + 2);
});

test('a delayed permission notification does not create a second wait', () => {
  const agent = {};
  applyActivity(agent, { state: 'waiting', reason: 'permission request', ts: now });
  applyActivity(agent, { state: 'waiting', reason: 'permission prompt', ts: now + 1 });
  assert.strictEqual(agent.state_since, now);
  assert.strictEqual(agent.reason, 'permission request');
});

test('a notification after a resolved request appears as a possible wait', () => {
  const agent = {};
  applyActivity(agent, { state: 'waiting', reason: 'permission request', permission_phase: 'request', ts: now });
  applyActivity(agent, { state: 'running', permission_phase: 'resolved', ts: now + 1 });
  applyActivity(agent, { state: 'waiting', reason: 'permission request', permission_phase: 'notification', ts: now + 2 });
  assert.strictEqual(agent.state, 'waiting');
  assert.strictEqual(agent.reason, 'possible permission request');
  applyActivity(agent, { state: 'running', permission_phase: 'start', ts: now + 3 });
  applyActivity(agent, { state: 'waiting', reason: 'permission request', permission_phase: 'notification', ts: now + 4 });
  assert.strictEqual(agent.state, 'waiting');
});

test('a notification-only wait after an explicit request remains visible', () => {
  const agent = {};
  applyActivity(agent, { state: 'waiting', reason: 'permission request', permission_phase: 'request', ts: now });
  applyActivity(agent, { state: 'running', permission_phase: 'resolved', ts: now + 1 });
  applyActivity(agent, { state: 'waiting', reason: 'permission request', permission_phase: 'notification', ts: now + 2 });
  assert.strictEqual(agent.state, 'waiting');
  assert.strictEqual(agent.reason, 'possible permission request');
});

test('late permission notifications do not reopen ended sessions', () => {
  const agent = {};
  applyActivity(agent, { state: 'waiting', reason: 'permission request', permission_phase: 'request', ts: now });
  applyActivity(agent, { state: 'ended', ts: now + 1 });
  applyActivity(agent, { state: 'waiting', reason: 'permission request', permission_phase: 'notification', ts: now + 2 });
  assert.strictEqual(agent.state, 'ended');
  applyActivity(agent, { state: 'idle', ts: now + 3 });
  applyActivity(agent, { state: 'waiting', reason: 'permission request', permission_phase: 'notification', ts: now + 4 });
  assert.strictEqual(agent.state, 'waiting');
  assert.strictEqual(agent.reason, 'possible permission request');
});

test('a notification-only permission wait is visible after an unrelated tool completes', () => {
  const agent = {};
  applyActivity(agent, { state: 'running', permission_phase: 'start', ts: now });
  applyActivity(agent, { state: 'running', permission_phase: 'resolved', ts: now + 1 });
  applyActivity(agent, { state: 'waiting', reason: 'permission request', permission_phase: 'notification', ts: now + 2 });
  assert.strictEqual(agent.state, 'waiting');
});
