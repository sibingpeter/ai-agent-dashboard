// Derived state: only a *running* agent can become stalled; waiting/blocked are expected to be silent.
const STALL_MS = 10 * 60 * 1000;

function applyActivity(agent, event) {
  agent.last_ts ??= event.ts;
  // Older logs classified Claude's generic inactivity notice as an input request.
  if (!event.state || (event.state === 'waiting' && event.reason === 'idle, waiting for input')) return;

  if (event.permission_phase === 'notification' && agent.permission_resolved) return;
  if (event.permission_phase === 'start' || event.permission_phase === 'request') agent.permission_resolved = false;
  if (event.permission_phase === 'resolved' || event.turn_finished || event.state === 'ended') agent.permission_resolved = true;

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

function derive(agent, now = Date.now()) {
  if (agent.state === 'running' && now - agent.last_ts > STALL_MS) return 'stalled';
  return agent.state;
}

module.exports = { applyActivity, derive, STALL_MS };
