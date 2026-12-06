// Derived state: only a *running* agent can become stalled; waiting/blocked are expected to be silent.
const STALL_MS = 10 * 60 * 1000;

function derive(agent, now = Date.now()) {
  if (agent.state === 'running' && now - agent.last_ts > STALL_MS) return 'stalled';
  return agent.state;
}

module.exports = { derive, STALL_MS };
