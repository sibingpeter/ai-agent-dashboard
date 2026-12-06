const http = require('http');
const path = require('path');
const { createHash } = require('crypto');
const cfg = require('./config');

// Fire-and-forget: short timeout, never throws, so a dead dashboard cannot hang an agent.
function post(ev, done) {
  const body = JSON.stringify(ev);
  const req = http.request(
    { host: '127.0.0.1', port: cfg.port, path: '/events', method: 'POST', timeout: 1500,
      headers: { 'content-type': 'application/json', 'x-token': cfg.token, 'content-length': Buffer.byteLength(body) } },
    (res) => { res.resume(); res.on('end', done); },
  );
  req.on('error', done);
  req.on('timeout', () => { req.destroy(); done(); });
  req.end(body);
}

function account() {
  const dir = process.env.CLAUDE_CONFIG_DIR;
  if (!dir) return 'default';
  const resolved = path.resolve(dir);
  const identity = process.platform === 'win32' ? resolved.toLowerCase() : resolved;
  const suffix = createHash('sha256').update(identity).digest('hex').slice(0, 12);
  return `${path.basename(identity) || 'profile'}-${suffix}`;
}

function client() {
  if (process.env.CLAUDE_CODE_ENTRYPOINT === 'claude-desktop') return 'Desktop';
  if (process.env.CLAUDE_CODE_ENTRYPOINT === 'cli') return 'Terminal';
}

module.exports = { post, account, client };
