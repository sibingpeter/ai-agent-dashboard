const STATES = new Set(['idle', 'running', 'waiting', 'blocked', 'reporting', 'failed', 'ended']);
const { applyActivity } = require('./state');
const { sanitizeEvent } = require('./event');

function timeline(content, cutoff) {
  const events = [];
  const states = new Map();
  for (const line of content.split('\n')) {
    let event;
    try { event = sanitizeEvent(JSON.parse(line)); } catch { continue; }
    if (!event || typeof event.agent_id !== 'string' || !event.agent_id ||
        !Number.isFinite(event.ts) || event.ts < cutoff || !STATES.has(event.state)) continue;
    const agent = states.get(event.agent_id) || {};
    const previous = agent.state;
    applyActivity(agent, event);
    states.set(event.agent_id, agent);
    if (previous === agent.state) continue;
    events.push({ agent_id: event.agent_id, state: agent.state, ts: event.ts });
    if (events.length > 200) events.shift();
  }
  return events.reverse();
}

module.exports = { timeline };
