const http = require('http');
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

const account = () => require('path').basename(process.env.CLAUDE_CONFIG_DIR || '') || 'default';

module.exports = { post, account };
