const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

async function freePort() {
  const listener = net.createServer();
  await new Promise((resolve, reject) => listener.once('error', reject).listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()));
  return port;
}

test('collector sanitizes incoming events and legacy replay before serving the timeline', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-events-'));
  const eventFile = path.join(dir, 'events.jsonl');
  const token = 'integration-test-token';
  const secret = 'sensitive-legacy-or-incoming-content';
  const now = Date.now();
  fs.writeFileSync(path.join(dir, 'token'), token);
  fs.writeFileSync(eventFile, JSON.stringify({
    agent_id: 'legacy-session', agent_name: 'legacy-project', state: 'reporting',
    reason: secret, prompt: secret, ts: now - 2000,
  }) + '\n');

  const port = await freePort();
  const child = spawn(process.execPath, [path.join(__dirname, '../src/server.js')], {
    env: { ...process.env, AGENT_DASHBOARD_HOME: dir, AGENT_DASHBOARD_PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk; });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      const finished = once(child, 'exit');
      child.kill();
      await finished;
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });

  await Promise.race([
    once(child.stdout, 'data'),
    once(child, 'exit').then(([code]) => { throw new Error(`Collector exited ${code}: ${stderr}`); }),
  ]);
  const base = `http://127.0.0.1:${port}`;
  const legacy = await (await fetch(base + '/api/agents')).json();
  const oldAgent = legacy.agents.find(agent => agent.agent_id === 'legacy-session');
  assert.equal(oldAgent.state, 'reporting');
  assert.equal(oldAgent.agent_name, '[Unknown] legacy-project');
  assert.ok(!JSON.stringify(legacy).includes(secret));

  const rejected = await fetch(base + '/events', {
    method: 'POST', headers: { 'x-token': 'incorrect', 'content-type': 'application/json' },
    body: JSON.stringify({ agent_id: 'rejected', state: 'running' }),
  });
  assert.equal(rejected.status, 401);

  const accepted = await fetch(base + '/events', {
    method: 'POST', headers: { 'x-token': token, 'content-type': 'application/json' },
    body: JSON.stringify({
      agent_id: 'new-session', agent_name: 'project', state: 'waiting', turn_finished: true,
      reason: `NEEDS INPUT: ${secret}`, prompt: secret, tool_input: { command: secret },
      limits: { five_hour: { used_percentage: 12, resets_at: 42, hidden: secret } },
    }),
  });
  assert.equal(accepted.status, 204);
  const stored = fs.readFileSync(eventFile, 'utf8').trim().split('\n').map(JSON.parse);
  const added = stored.find(event => event.agent_id === 'new-session');
  assert.equal(added.reason, 'agent requested input');
  assert.deepEqual(added.limits, { five_hour: { used_percentage: 12, resets_at: 42 } });
  assert.ok(!JSON.stringify(added).includes(secret));

  const agents = await (await fetch(base + '/api/agents')).json();
  assert.equal(agents.agents.find(agent => agent.agent_id === 'new-session').state, 'waiting');
  assert.equal(agents.agents.find(agent => agent.agent_id === 'new-session').reason, `NEEDS INPUT: ${secret}`);
  assert.ok(!JSON.stringify(agents).includes('tool_input'));
  const history = await (await fetch(base + '/api/timeline')).json();
  assert.ok(history.events.some(event => event.agent_id === 'legacy-session' && event.state === 'reporting'));
  assert.ok(history.events.some(event => event.agent_id === 'new-session' && event.state === 'waiting'));
  for (const event of history.events) {
    assert.deepEqual(Object.keys(event).sort(), ['agent_id', 'state', 'ts']);
  }
  assert.ok(!JSON.stringify(history).includes(secret));
});

test('collector refuses to start with an empty token file', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-token-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'token'), '\n');
  const child = spawn(process.execPath, [path.join(__dirname, '../src/server.js')], {
    env: { ...process.env, AGENT_DASHBOARD_HOME: dir, AGENT_DASHBOARD_PORT: String(await freePort()) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.on('data', chunk => { stderr += chunk; });
  const [code] = await once(child, 'exit');
  assert.notEqual(code, 0);
  assert.match(stderr, /token is missing or too short/);
});

test('a new data directory gets a complete token on first use', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-newtoken-'));
  try {
    const { execFileSync } = require('node:child_process');
    const token = execFileSync(process.execPath, ['-e', 'process.stdout.write(require(process.argv[1]).token)', path.join(__dirname, '../src/config.js')],
      { env: { ...process.env, AGENT_DASHBOARD_HOME: dir } }).toString();
    assert.match(token, /^[0-9a-f]{48}$/);
    assert.deepEqual(fs.readdirSync(dir), ['token'], 'no temporary token file is left behind');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
