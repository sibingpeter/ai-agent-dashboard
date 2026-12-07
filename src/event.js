const STATES = new Set(['idle', 'running', 'waiting', 'blocked', 'reporting', 'failed', 'ended']);
const PHASES = new Set(['start', 'prompt', 'request', 'resolved', 'notification', 'actor_end']);
const REASONS = new Set(['permission request', 'permission prompt', 'possible permission request', 'rate limit', 'stop failure', 'idle, waiting for input']);

function sanitizeEvent(input) {
  if (!input || typeof input !== 'object' || typeof input.agent_id !== 'string' || !input.agent_id) return null;
  const event = { agent_id: input.agent_id, version: 1 };
  for (const key of ['account', 'cwd', 'agent_name', 'session_name', 'model']) {
    if (typeof input[key] === 'string' && input[key].length <= 1024) event[key] = input[key];
  }
  for (const key of ['actor_id', 'tool_use_id']) {
    if (typeof input[key] === 'string' && input[key] && input[key].length <= 256) event[key] = input[key];
  }
  if (['claude', 'cursor', 'codex'].includes(input.tool)) event.tool = input.tool;
  if (['Terminal', 'Desktop'].includes(input.client)) event.client = input.client;
  if (typeof input.ticket === 'string' && /^CC-\d+$/.test(input.ticket)) event.ticket = input.ticket;
  const timestamp = typeof input.ts === 'number' ? input.ts : typeof input.ts === 'string' && input.ts.trim() ? Number(input.ts) : NaN;
  if (Number.isFinite(timestamp)) event.ts = timestamp;
  if (STATES.has(input.state)) event.state = input.state;
  if (PHASES.has(input.permission_phase)) event.permission_phase = input.permission_phase;
  if (input.turn_finished === true) event.turn_finished = true;
  if (Number.isFinite(input.cost) && input.cost >= 0) event.cost = input.cost;
  if (REASONS.has(input.reason)) event.reason = input.reason;
  else if (input.state === 'blocked') event.reason = 'agent reported blocked';
  else if (input.state === 'waiting' && input.turn_finished) event.reason = 'agent requested input';
  if (input.limits && typeof input.limits === 'object') {
    const limits = {};
    for (const key of ['five_hour', 'seven_day']) {
      const window = input.limits[key];
      if (!window || typeof window !== 'object') continue;
      const safe = {};
      for (const field of ['used_percentage', 'resets_at']) {
        if (Number.isFinite(window[field])) safe[field] = window[field];
      }
      if (Object.keys(safe).length) limits[key] = safe;
    }
    if (Object.keys(limits).length) event.limits = limits;
  }
  return event;
}

module.exports = { sanitizeEvent };
