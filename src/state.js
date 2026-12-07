// Derived state: only a *running* agent can become stalled; waiting/blocked are expected to be silent.
const STALL_MS = 10 * 60 * 1000;
const sessions = new WeakMap();

function applySingleActivity(agent, event) {
  agent.last_ts ??= event.ts;
  // Older logs classified Claude's generic inactivity notice as an input request.
  if (!event.state || (event.state === 'waiting' && event.reason === 'idle, waiting for input')) return;

  if (event.permission_phase === 'notification' && agent.state === 'ended') return;
  if (event.permission_phase === 'notification' && agent.permission_resolved) {
    event = { ...event, reason: 'possible permission request' };
  }
  if (event.permission_phase === 'start' || event.permission_phase === 'prompt') {
    agent.permission_resolved = false;
    agent.permission_requested = false;
  }
  if (event.permission_phase === 'request') {
    agent.permission_resolved = false;
    agent.permission_requested = true;
  }
  if ((event.permission_phase === 'resolved' || event.turn_finished || event.state === 'ended') && agent.permission_requested) {
    agent.permission_resolved = true;
  }

  // Earlier hooks used a different reason for the same permission request.
  if (event.state === 'waiting' && event.reason === 'permission prompt') {
    event = { ...event, reason: 'permission request' };
  }
  if (agent.state !== event.state || (event.reason != null && agent.reason !== event.reason)) agent.state_since = event.ts;
  if (event.reason != null || agent.state !== event.state) agent.reason = event.reason ?? '';
  agent.state = event.state;
  agent.last_ts = event.ts;
  if (event.turn_finished || event.state === 'reporting' || event.state === 'failed') {
    agent.last_outcome = { state: event.state, reason: agent.reason, ts: event.ts };
  }
}

function applyActivity(agent, event) {
  let session = sessions.get(agent);
  if (!session) {
    session = { parent: { state: agent.state }, pending: new Map() };
    sessions.set(agent, session);
  }
  const parent = session.parent;
  const actor = event.actor_id || '';
  const tool = event.tool_use_id || '';
  let waiting = session.pending.get(actor);

  if (parent.state === 'ended' && event.state &&
      (actor || (event.state !== 'idle' && event.permission_phase !== 'prompt' &&
        !(event.state === 'running' && !event.permission_phase)))) return;
  if (!actor) {
    applySingleActivity(parent, event);
    if (event.state === 'ended') session.pending.clear();
    else if (event.turn_finished || event.permission_phase === 'prompt') session.pending.delete('');
  } else if (event.permission_phase !== 'actor_end' && event.state === 'running' && (parent.state === 'running' || parent.state === 'idle' || !parent.state)) {
    applySingleActivity(parent, { state: 'running', ts: event.ts });
  }

  if (actor && event.permission_phase === 'actor_end') {
    session.pending.delete(actor);
    if (parent.state === 'running') parent.last_ts = event.ts;
  } else if (event.permission_phase === 'request' || event.permission_phase === 'notification') {
    if (!waiting) {
      waiting = new Map();
      session.pending.set(actor, waiting);
    }
    const key = event.permission_phase === 'notification' ? '' : tool || null;
    if (!waiting.has(key)) waiting.set(key, { ts: event.ts, reason: !actor && event.permission_phase === 'notification' ? parent.reason : event.reason || 'permission request' });
  } else if (event.permission_phase === 'resolved' && waiting) {
    if (tool) {
      waiting.delete(tool);
      waiting.delete('');
    } else {
      waiting.delete('');
    }
    if (waiting.has(null)) waiting.get(null).reason = 'possible permission request';
    if (!waiting.size) session.pending.delete(actor);
  }

  const waits = [...session.pending.values()].flatMap((entries) => [...entries.values()]);
  if (waits.length) {
    const first = waits.reduce((oldest, item) => item.ts < oldest.ts ? item : oldest);
    Object.assign(agent, parent, { state: 'waiting', reason: first.reason, state_since: first.ts, last_ts: first.ts });
  } else {
    Object.assign(agent, parent);
  }
}

function derive(agent, now = Date.now()) {
  if (agent.state === 'running' && now - agent.last_ts > STALL_MS) return 'stalled';
  return agent.state;
}

module.exports = { applyActivity, derive, STALL_MS };
