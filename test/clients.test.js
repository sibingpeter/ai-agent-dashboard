const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const src = (name) => path.join(__dirname, '../src', name);

function tempHome(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dashboard-clients-'));
  fs.writeFileSync(path.join(dir, 'token'), 'client-test-token-value');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// Fake collector: records event bodies, or serves a fixed /api/agents reply.
async function collector(t, reply) {
  const posted = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      if (req.method === 'POST') { posted.push(JSON.parse(body)); return res.writeHead(204).end(); }
      res.writeHead(reply.status || 200).end(reply.body);
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return { port: server.address().port, posted };
}

async function run(script, env, stdin) {
  const child = spawn(process.execPath, [src(script)], { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  let stdout = '';
  child.stdout.on('data', (c) => { stdout += c; });
  child.stdin.end(stdin);
  const [code] = await once(child, 'exit');
  return { code, stdout };
}

test('hook forwards subagent tool and permission events to the parent session, silently', async (t) => {
  const home = tempHome(t);
  const { port, posted } = await collector(t, {});
  const env = { AGENT_DASHBOARD_HOME: home, AGENT_DASHBOARD_PORT: String(port) };
  const base = { session_id: 'parent-session', cwd: home, agent_id: 'subagent-1', agent_type: 'reviewer' };

  for (const hook_event_name of ['PreToolUse', 'PermissionRequest', 'PostToolUse', 'Stop', 'StopFailure', 'SessionEnd', 'SubagentStop']) {
    const result = await run('hook.js', env, JSON.stringify({ ...base, tool_use_id: 'tool-1', hook_event_name }));
    assert.equal(result.code, 0);
    assert.equal(result.stdout, '', `${hook_event_name} must print nothing`);
  }
  assert.deepEqual(posted.map((e) => [e.agent_id, e.state, e.permission_phase]), [
    ['parent-session', 'running', 'start'],
    ['parent-session', 'waiting', 'request'],
    ['parent-session', 'running', 'resolved'],
    ['parent-session', 'running', 'actor_end'],
  ]);
  assert.ok(posted.every((event) => event.actor_id === 'subagent-1' && event.tool_use_id === 'tool-1'));
});

test('hook exits 0 without output when the collector is down or input is not JSON', async (t) => {
  const home = tempHome(t);
  const { port } = await collector(t, {});
  const env = { AGENT_DASHBOARD_HOME: home, AGENT_DASHBOARD_PORT: '1' };
  const down = await run('hook.js', env, JSON.stringify({ session_id: 's', cwd: home, hook_event_name: 'PreToolUse' }));
  assert.deepEqual(down, { code: 0, stdout: '' });
  const garbage = await run('hook.js', { ...env, AGENT_DASHBOARD_PORT: String(port) }, 'not json');
  assert.deepEqual(garbage, { code: 0, stdout: '' });
});

test('status line still prints when the dashboard config cannot load', async (t) => {
  const home = tempHome(t);
  const blocked = path.join(home, 'token', 'nested'); // a path under a file: mkdir fails
  const result = await run('statusline.js', { AGENT_DASHBOARD_HOME: blocked },
    JSON.stringify({ session_id: 's', rate_limits: { five_hour: { used_percentage: 41.6 } } }));
  assert.equal(result.code, 0);
  assert.equal(result.stdout.trim(), '5h 42% | 7d -');
});

async function firstDraw(t, reply) {
  const home = tempHome(t);
  const { port } = await collector(t, reply);
  const child = spawn(process.execPath, [src('term.js')], {
    env: { ...process.env, AGENT_DASHBOARD_HOME: home, AGENT_DASHBOARD_PORT: String(port) },
  });
  t.after(() => child.kill());
  const [chunk] = await once(child.stdout, 'data');
  return String(chunk);
}

test('terminal view strips control characters from untrusted text', async (t) => {
  const evil = 'x\u001b]52;c;SGVsbG8=\u0007y\u009b2J';
  const output = await firstDraw(t, { body: JSON.stringify({
    now: 1000, limits: {},
    agents: [{ agent_id: evil, agent_name: evil, account: evil, tool: 'claude', state: 'waiting', reason: evil, last_ts: 1000 }],
  }) });
  assert.ok(output.startsWith('\x1Bc'));
  assert.equal(output.slice(2).match(/[\x00-\x09\x0b-\x1f\x7f-\x9f]/), null);
  assert.ok(output.includes('x]52;c;SGVsbG8=y2J'));
});

test('terminal view reports a non-JSON response instead of crashing', async (t) => {
  const output = await firstDraw(t, { status: 404, body: 'not found' });
  assert.match(output, /unexpected response \(HTTP 404\)/);
});
