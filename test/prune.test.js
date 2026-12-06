const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const serverSource = fs.readFileSync(require.resolve('../src/server'), 'utf8');

function runServer(renameFails = false, writeFails = false) {
  const retained = JSON.stringify({ agent_id: 'retained', ts: Date.now(), state: 'running' }) + '\n';
  const events = JSON.stringify({ agent_id: 'expired', ts: 1, state: 'ended' }) + '\n' + retained;
  const files = new Map([['events.jsonl', events]]);
  let listening;
  let handler;
  let retry;
  const errors = [];
  const fakeFs = {
    realpathSync: (dir) => dir,
    existsSync: (file) => files.has(file),
    readFileSync: (file) => files.get(file),
    writeFileSync: (file, content) => {
      if (writeFails) throw new Error('write failed');
      files.set(file, content);
    },
    renameSync: (from, to) => {
      if (renameFails) throw new Error('rename failed');
      files.set(to, files.get(from));
      files.delete(from);
    },
    unlinkSync: (file) => files.delete(file),
  };
  const modules = {
    fs: fakeFs,
    net: { createServer: () => ({ on() {}, listen: (port, host, callback) => callback(), close() {} }) },
    http: { createServer: (callback) => { handler = callback; return { on() {}, listen: (port, host, onListen) => { listening = onListen; } }; } },
    './config': { dir: 'dashboard', eventsFile: 'events.jsonl', retentionMs: 10000, port: 4777 },
    './state': require('../src/state'),
    './jira': { start() {}, state: { open: [] } },
  };
  vm.runInNewContext(serverSource, {
    require: (name) => modules[name] || require(name),
    process,
    console: { log() {}, error: (...args) => errors.push(args.join(' ')) },
    setInterval: (callback) => { retry = callback; return { unref() {} }; },
  });
  return {
    files, events, retained, errors,
    listen: () => listening(),
    retry: () => retry(),
    allowRename: () => { renameFails = false; },
    allowWrite: () => { writeFails = false; },
    agents: () => {
      let body;
      handler({ method: 'GET', url: '/api/agents', headers: { host: 'localhost' } },
        { writeHead() {}, end(value) { body = value; } });
      return JSON.parse(body).agents;
    },
  };
}

test('a collector that cannot listen leaves the existing event log untouched', () => {
  const server = runServer();
  assert.equal(server.files.get('events.jsonl'), server.events);
  assert.equal(server.files.size, 1);
});

test('a failed temporary write preserves the original and retries later', () => {
  const server = runServer(false, true);
  server.listen();
  assert.equal(server.files.get('events.jsonl'), server.events);
  assert.equal(server.agents()[0].agent_id, 'retained');
  assert.match(server.errors[0], /write failed/);
  server.allowWrite();
  server.retry();
  assert.equal(server.files.get('events.jsonl'), server.retained);
});

test('pruning replaces the log after listening and leaves the original on rename failure', () => {
  const successful = runServer();
  successful.listen();
  assert.equal(successful.files.get('events.jsonl'), successful.retained);
  assert.equal(successful.files.size, 1);

  const failing = runServer(true);
  failing.listen();
  assert.equal(failing.files.get('events.jsonl'), failing.events);
  assert.equal(failing.files.size, 1);
  assert.equal(failing.agents().length, 1);
  assert.equal(failing.agents()[0].agent_id, 'retained');
  assert.match(failing.errors[0], /rename failed/);
  failing.allowRename();
  failing.retry();
  assert.equal(failing.files.get('events.jsonl'), failing.retained);
});
