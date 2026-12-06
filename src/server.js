const http = require('http');
const net = require('net');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cfg = require('./config');
const { applyActivity, derive } = require('./state');
const { timeline } = require('./timeline');
const { sanitizeEvent } = require('./event');
const jira = require('./jira');

const agents = new Map();
let limits = Object.create(null); // per account: { five_hour, seven_day, ts }
let timelineCache = { signature: null, events: [] };

function apply(ev) {
  const a = agents.get(ev.agent_id) || { agent_id: ev.agent_id, state: 'idle', ticket: null };
  for (const k of ['tool', 'account', 'cwd', 'agent_name', 'session_name', 'client'])
    if (ev[k] != null) a[k] = ev[k];
  applyActivity(a, ev);
  if (ev.ticket) a.ticket = ev.ticket; // sticky once seen
  if (ev.cost != null) a.cost = ev.cost;
  if (ev.model) a.model = ev.model;
  if (ev.limits && ev.account) limits[ev.account] = { ...ev.limits, ts: ev.ts };
  agents.set(ev.agent_id, a);
}

function prune() {
  if (!fs.existsSync(cfg.eventsFile)) return;
  const cutoff = Date.now() - cfg.retentionMs;
  const keep = fs.readFileSync(cfg.eventsFile, 'utf8').split('\n').filter((l) => {
    try {
      const event = JSON.parse(l);
      return event.ts >= cutoff;
    } catch { return false; }
  });
  const temporary = `${cfg.eventsFile}.${process.pid}.${crypto.randomBytes(8).toString('hex')}.tmp`;
  try {
    fs.writeFileSync(temporary, keep.length ? keep.join('\n') + '\n' : '', { flag: 'wx', mode: 0o600 });
    fs.renameSync(temporary, cfg.eventsFile);
  } catch (err) {
    try { fs.unlinkSync(temporary); } catch {}
    console.error('Dashboard event log pruning failed:', err.code || err.message);
  }
  agents.clear();
  limits = Object.create(null);
  keep.forEach((l) => {
    const event = sanitizeEvent(JSON.parse(l));
    if (event) apply(event);
  });
}

const view = () => {
  const now = Date.now();
  const open = new Set(jira.state.open.map((t) => t.key));
  return [...agents.values()]
    .map((a) => ({
      ...a,
      agent_name: `${a.client ? '[' + a.client + '] ' : '[Unknown] '}${a.agent_name || a.agent_id}${a.session_name ? '\\' + a.session_name : ''}`,
      state: derive(a, now),
      ticket_open: open.has(a.ticket),
    }))
    .sort((x, y) => y.last_ts - x.last_ts);
};

const send = (res, code, body, type = 'application/json') => {
  res.writeHead(code, { 'content-type': type });
  res.end(body);
};

const server = http.createServer((req, res) => {
  // DNS-rebinding guard: only answer to loopback host names.
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host || '')) return send(res, 403, '');

  if (req.method === 'POST' && req.url === '/events') {
    const got = Buffer.from(String(req.headers['x-token'] || ''));
    const want = Buffer.from(cfg.token);
    if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return send(res, 401, '');
    let body = '';
    req.on('data', (c) => { body += c; if (body.length > 65536) req.destroy(); });
    req.on('end', () => {
      try {
        const input = JSON.parse(body);
        const ev = sanitizeEvent(input);
        if (!ev) return send(res, 400, '');
        ev.ts = Date.now(); // server clock; client clocks are not trusted
        fs.appendFileSync(cfg.eventsFile, JSON.stringify(ev) + '\n');
        timelineCache.signature = null;
        let liveEvent = ev;
        if (ev.turn_finished && typeof input.reason === 'string' &&
            ((ev.state === 'blocked' && /^BLOCKED:/i.test(input.reason)) ||
             (ev.state === 'waiting' && /^NEEDS INPUT:/i.test(input.reason)))) {
          liveEvent = { ...ev, reason: input.reason.slice(0, 200) };
        }
        apply(liveEvent);
        res.writeHead(204).end(); // empty body: hooks must never receive a permission decision
      } catch { send(res, 400, ''); }
    });
    return;
  }
  if (req.method === 'GET' && req.url === '/api/agents') return send(res, 200, JSON.stringify({ now: Date.now(), agents: view(), limits, jira: jira.state }));
  if (req.method === 'GET' && req.url === '/api/timeline') {
    try {
      const stat = fs.existsSync(cfg.eventsFile) ? fs.statSync(cfg.eventsFile) : null;
      const signature = stat ? `${stat.size}:${stat.mtimeMs}` : 'empty';
      if (timelineCache.signature !== signature) {
        const content = stat ? fs.readFileSync(cfg.eventsFile, 'utf8') : '';
        timelineCache = { signature, events: timeline(content, Date.now() - cfg.retentionMs) };
      }
      return send(res, 200, JSON.stringify({ events: timelineCache.events.filter(event => event.ts >= Date.now() - cfg.retentionMs) }));
    } catch {
      return send(res, 500, JSON.stringify({ error: 'Timeline unavailable' }));
    }
  }
  if (req.method === 'GET' && req.url === '/api/summary') {
    const v = view();
    const counts = {};
    v.forEach((a) => { counts[a.state] = (counts[a.state] || 0) + 1; });
    const needs = v.filter((a) => ['waiting', 'blocked', 'failed', 'stalled'].includes(a.state));
    const j = jira.state;
    const jira_summary = { configured: j.configured, error: j.error, open: j.open.length, blockers: j.blockers, done_today: j.done_today.length, done_week: j.done_week.length };
    return send(res, 200, JSON.stringify({ counts, needs_attention: needs, limits, jira: jira_summary }));
  }
  if (req.method === 'GET' && (req.url === '/' || req.url === '/index.html'))
    return send(res, 200, fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html')), 'text/html');
  send(res, 404, '');
});

// The OS releases this directory-specific lock even if the collector crashes.
const directory = fs.realpathSync(cfg.dir);
const lockKey = process.platform === 'win32' ? directory.toLowerCase() : directory;
const lockPort = 20000 + crypto.createHash('sha256').update(lockKey).digest().readUInt32BE(0) % 45536;
const lock = net.createServer();
if (lockPort === cfg.port) {
  // Share the listener when the directory lock and configured HTTP port coincide.
  lock.on('connection', (socket) => server.emit('connection', socket));
}
lock.on('error', (err) => {
  console.error('Dashboard data directory is in use or its lock is unavailable:', err.code || err.message);
  process.exitCode = 1;
});
lock.listen(lockPort, '127.0.0.1', () => {
  server.on('error', (err) => {
    console.error('Dashboard server failed:', err.code || err.message);
    lock.close();
    process.exitCode = 1;
  });
  const start = () => {
    prune();
    jira.start();
    setInterval(prune, 24 * 3600 * 1000).unref();
    console.log(`dashboard on http://127.0.0.1:${cfg.port}`);
  };
  if (lockPort === cfg.port) start();
  else server.listen(cfg.port, '127.0.0.1', start);
});
