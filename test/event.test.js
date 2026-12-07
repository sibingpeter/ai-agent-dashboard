const test = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeEvent } = require('../src/event');

test('event storage allowlists metadata and strips free-text and nested payloads', () => {
  const event = sanitizeEvent({
    agent_id: 'session', state: 'waiting', turn_finished: true,
    reason: 'NEEDS INPUT: private prompt', prompt: 'secret', tool_input: { command: 'secret' },
    limits: { five_hour: { used_percentage: 12, resets_at: 42, secret: 'secret' }, secret: 'secret' },
  });
  assert.deepEqual(event, {
    agent_id: 'session', version: 1, state: 'waiting', turn_finished: true, reason: 'agent requested input',
    limits: { five_hour: { used_percentage: 12, resets_at: 42 } },
  });
});

test('legacy reporting text is removed while state and identity survive', () => {
  assert.deepEqual(sanitizeEvent({ agent_id: 'a', ts: 1, state: 'reporting', reason: 'private output', agent_name: 'project' }),
    { agent_id: 'a', version: 1, agent_name: 'project', ts: 1, state: 'reporting' });
  assert.equal(sanitizeEvent({ agent_id: '' }), null);
});

test('subagent and tool identifiers survive storage for replay', () => {
  const event = sanitizeEvent({ agent_id: 'parent', actor_id: 'child', tool_use_id: 'tool-1', state: 'waiting', permission_phase: 'request', ts: 1 });
  assert.equal(event.actor_id, 'child');
  assert.equal(event.tool_use_id, 'tool-1');
});
