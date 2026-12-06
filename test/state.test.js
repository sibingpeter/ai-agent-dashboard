const test = require('node:test');
const assert = require('node:assert');
const { derive, STALL_MS } = require('../src/state');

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
