const STATES = new Set(['idle', 'running', 'waiting', 'blocked', 'reporting', 'failed', 'ended']);
const { applyActivity } = require('./state');
const { sanitizeEvent } = require('./event');

// Kept in memory and fed one stored event at a time, so serving it needs no log re-read.
function createTimeline() {
  return { states: new Map(), events: [] };
}

function addTimelineEvent(history, event, cutoff) {
  if (!event || typeof event.agent_id !== 'string' || !event.agent_id ||
      !Number.isFinite(event.ts) || event.ts < cutoff || !STATES.has(event.state)) return;
  const agent = history.states.get(event.agent_id) || {};
  const previous = agent.state;
  applyActivity(agent, event);
  history.states.set(event.agent_id, agent);
  if (previous === agent.state) return;
  history.events.push({ agent_id: event.agent_id, state: agent.state, ts: event.ts });
  if (history.events.length > 200) history.events.shift();
}

const recentTransitions = (history) => history.events.slice().reverse();

function timeline(content, cutoff) {
  const history = createTimeline();
  for (const line of content.split('\n')) {
    let event;
    try { event = sanitizeEvent(JSON.parse(line)); } catch { continue; }
    addTimelineEvent(history, event, cutoff);
  }
  return recentTransitions(history);
}

module.exports = { timeline, createTimeline, addTimelineEvent, recentTransitions };
