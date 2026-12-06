const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync(require('node:path').join(__dirname, '../public/index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]
  .replace('tick(); setInterval(tick, 3000);', '');

function dashboard(storage, notifications, options = {}) {
  function Notification(title) {
    if (options.failNotification) throw new Error('notification unavailable');
    notifications.push(title);
  }
  Notification.permission = options.permission || 'granted';
  const context = {
    document: { getElementById: () => ({}) },
    localStorage: storage,
    Notification,
    navigator: options.navigator,
  };
  vm.runInNewContext(script, context);
  return (agent) => context.notifyAttention(agent);
}

test('notifies once per attention transition across reloads', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
  };
  const notices = [];
  const first = { agent_id: 'a', agent_name: 'Agent', state: 'waiting', reason: 'permission', state_since: 1, last_ts: 1 };
  dashboard(storage, notices)(first);
  dashboard(storage, notices)(first);
  dashboard(storage, notices)({ ...first, state_since: 2 });
  assert.equal(notices.length, 2);
});

test('stored notification identity excludes live reason text', () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
  values.set('attention-notified', 'old private detail');
  values.set('attention-dismissed', 'old private detail');
  dashboard(storage, [])({ agent_id: 'a', agent_name: 'Agent', state: 'waiting', reason: 'private detail', state_since: 1, last_ts: 1 });
  assert.ok(!JSON.stringify([...values]).includes('private detail'));
});

test('two tabs serialize and reread notification state before sending', async () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
  };
  let tail = Promise.resolve();
  const navigator = { locks: { request(name, callback) {
    const result = tail.then(callback);
    tail = result.catch(() => {});
    return result;
  } } };
  const notices = [];
  const agent = { agent_id: 'a', agent_name: 'Agent', state: 'waiting', state_since: 1, last_ts: 1 };
  const firstTab = dashboard(storage, notices, { navigator });
  const secondTab = dashboard(storage, notices, { navigator });
  await Promise.all([firstTab(agent), secondTab(agent)]);
  assert.equal(notices.length, 1);
  await secondTab({ ...agent, state_since: 2 });
  assert.equal(notices.length, 2);
});

test('continues in memory when storage fails and retries failed notifications', () => {
  const storage = { getItem() { throw Error(); }, setItem() { throw Error(); } };
  const notices = [];
  const agent = { agent_id: 'a', agent_name: 'Agent', state: 'waiting', last_ts: 1 };
  const notify = dashboard(storage, notices);
  notify(agent);
  notify(agent);
  assert.equal(notices.length, 1);
  dashboard(storage, notices, { failNotification: true })(agent);
  dashboard(storage, notices)(agent);
  assert.equal(notices.length, 2);
});
