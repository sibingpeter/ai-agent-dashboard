const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../public/index.html'), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1]
  .replace('tick(); setInterval(tick, 3000);', '');

function page(storage) {
  const elements = new Map();
  const document = { activeElement: null };
  function element() {
    let text = '';
    return {
      children: [], dataset: {}, style: {},
      set textContent(value) { text = value; this.children = []; },
      get textContent() { return text; },
      append(child) { this.children.push(child); },
      focus() { document.activeElement = this; },
    };
  }
  document.getElementById = (id) => {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  };
  document.createElement = element;
  const context = { document, localStorage: storage };
  vm.runInNewContext(script, context);
  return { render: (data) => context.attention(data), restore: (key) => context.setDismissal(key, null), list: () => elements.get('attention-list'), document };
}

function sharedStorage() {
  const data = new Map();
  return {
    getItem: key => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
    key: index => [...data.keys()][index] ?? null,
    get length() { return data.size; },
  };
}

const event = { agent_id: 'a', agent_name: 'A', state: 'waiting', state_since: 1, last_ts: 1 };
const snapshot = { agents: [event], now: 10 };

test('polling restores focus to the same attention button', () => {
  const dashboard = page(sharedStorage());
  dashboard.render(snapshot);
  const button = dashboard.list().children[0].children[3];
  button.focus();
  dashboard.render(snapshot);
  assert.equal(dashboard.document.activeElement.textContent, 'Acknowledge');
  assert.notEqual(dashboard.document.activeElement, button);
});

test('old inactive dismissals are pruned while active entries and legacy tombstones survive', () => {
  const storage = sharedStorage();
  const prefix = 'attention-dismissal-v3:';
  const old = JSON.stringify(['old', 'waiting', 1]);
  const active = JSON.stringify(['a', 'waiting', 1]);
  const restored = JSON.stringify(['restored', 'waiting', 1]);
  storage.setItem(prefix + old, JSON.stringify('acknowledged'));
  storage.setItem(prefix + active, JSON.stringify('acknowledged'));
  storage.setItem(prefix + restored, 'null');
  storage.setItem('attention-dismissed-v2', JSON.stringify({ [restored]: 'acknowledged' }));
  page(storage).render({ agents: [event], now: 32 * 24 * 3600 * 1000 });
  assert.equal(storage.getItem(prefix + old), null);
  assert.equal(storage.getItem(prefix + active), '"acknowledged"');
  assert.equal(storage.getItem(prefix + restored), 'null');
});

test('acknowledgements from one tab survive another tab polling and reload', () => {
  const storage = sharedStorage();
  const first = page(storage), second = page(storage);
  first.render(snapshot);
  second.render(snapshot);
  first.list().children[0].children[3].onclick();
  second.render(snapshot);
  const reloaded = page(storage);
  reloaded.render(snapshot);
  assert.equal(reloaded.list().textContent, '1 acknowledged or snoozed.');
});

test('legacy dismissals can be restored without returning after reload', () => {
  const storage = sharedStorage();
  storage.setItem('attention-dismissed-v2', JSON.stringify({ '["a","waiting",1]': 'acknowledged' }));
  const dashboard = page(storage);
  dashboard.render(snapshot);
  assert.equal(dashboard.list().textContent, '1 acknowledged or snoozed.');
  dashboard.restore('["a","waiting",1]');
  const reopened = page(storage);
  reopened.render(snapshot);
  assert.equal(reopened.list().children[0].children[3].textContent, 'Acknowledge');
});
