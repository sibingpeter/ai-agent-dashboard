const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const dir = process.env.AGENT_DASHBOARD_HOME || path.join(os.homedir(), '.agent-dashboard');
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });

// Token lives outside the repo; generated once. 'wx' avoids a check-then-write race.
// Mode bits only bite on POSIX; on Windows the user-profile ACL is what protects it.
const tokenFile = path.join(dir, 'token');
try {
  fs.writeFileSync(tokenFile, crypto.randomBytes(24).toString('hex'), { mode: 0o600, flag: 'wx' });
} catch (e) {
  if (e.code !== 'EEXIST') throw e;
}

module.exports = {
  dir,
  port: Number(process.env.AGENT_DASHBOARD_PORT) || 4777,
  token: fs.readFileSync(tokenFile, 'utf8').trim(),
  eventsFile: path.join(dir, 'events.jsonl'),
  rawFile: path.join(dir, 'raw.jsonl'), // probe: raw hook payloads, to verify real field values
  retentionMs: 30 * 24 * 3600 * 1000,
};
