const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1].replace('tick(); setInterval(tick, 3000);', '');

// Stable fake elements, so state written by one call can be read by the next.
function page(fetch, timers = { setTimeout, clearTimeout }) {
  const elements = new Map();
  const element = () => ({ hidden: false, textContent: '', value: '', style: {}, dataset: {}, children: [], append(child) { this.children.push(child); }, insertRow: () => ({ insertCell: () => ({}) }) });
  const context = {
    document: { getElementById: (id) => elements.get(id) || elements.set(id, element()).get(id), createElement: element },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    fetch, AbortController, ...timers,
  };
  vm.runInNewContext(script, context);
  return { tick: () => context.tick(), status: () => elements.get('collector-status'),
    timeline: () => context.updateTimeline([]), timelineText: () => elements.get('timeline-events').textContent };
}

test('page warns when the collector is unreachable and clears the warning on recovery', async () => {
  let reply = () => Promise.reject(new Error('connection refused'));
  const dashboard = page((url) => reply(url));
  await dashboard.tick();
  assert.equal(dashboard.status().hidden, false);
  assert.match(dashboard.status().textContent, /Collector unavailable since .*out of date/);
  const first = dashboard.status().textContent;

  reply = () => Promise.resolve({ ok: false, json: async () => ({}) });
  await dashboard.tick();
  assert.equal(dashboard.status().textContent, first, 'the outage start time is kept across failures');

  const body = { now: 1, agents: [], limits: {}, jira: { configured: false } };
  reply = (url) => Promise.resolve({ ok: true, json: async () => (url === '/api/timeline' ? { events: [] } : body) });
  await dashboard.tick();
  assert.equal(dashboard.status().hidden, true);
  assert.equal(dashboard.status().textContent, '');
});

test('polling serializes slow requests and recovers after timeout', async () => {
  const requests = [];
  const deadlines = [];
  const dashboard = page((url) => {
    if (url === '/api/timeline') return Promise.resolve({ ok: true, json: async () => ({ events: [] }) });
    return new Promise((resolve, reject) => requests.push({ resolve, reject }));
  }, { setTimeout: callback => { deadlines.push(callback); return deadlines.length; }, clearTimeout() {} });
  const body = { now: 1, agents: [], limits: {}, jira: { configured: false } };
  const slow = dashboard.tick();
  await dashboard.tick();
  assert.equal(requests.length, 1, 'a slow request is not replaced by the next poll');
  requests[0].resolve({ ok: true, json: async () => body });
  await slow;
  assert.equal(dashboard.status().hidden, true);

  const hung = dashboard.tick();
  deadlines[deadlines.length - 1]();
  await hung;
  assert.equal(dashboard.status().hidden, false);
  const recovery = dashboard.tick();
  requests[2].resolve({ ok: true, json: async () => body });
  await recovery;
  requests[1].resolve({ ok: true, json: async () => body });
  await Promise.resolve();
  assert.equal(dashboard.status().hidden, true, 'the timed-out response cannot change the recovered state');
});

test('timeline polling allows slow responses and recovers from a hung request', async () => {
  const requests = [];
  const deadlines = [];
  const dashboard = page(() => new Promise(resolve => requests.push(resolve)),
    { setTimeout: callback => { deadlines.push(callback); return deadlines.length; }, clearTimeout() {} });
  const slow = dashboard.timeline();
  await dashboard.timeline();
  assert.equal(requests.length, 1);
  requests[0]({ ok: true, json: async () => ({ events: [] }) });
  await slow;
  assert.equal(dashboard.timelineText(), 'No matching transitions.');

  const hung = dashboard.timeline();
  deadlines[1]();
  await hung;
  assert.equal(dashboard.timelineText(), 'Timeline unavailable.');
  const recovery = dashboard.timeline();
  requests[2]({ ok: true, json: async () => ({ events: [] }) });
  await recovery;
  requests[1]({ ok: true, json: async () => ({ events: [] }) });
  await Promise.resolve();
  assert.equal(dashboard.timelineText(), 'No matching transitions.');
});
