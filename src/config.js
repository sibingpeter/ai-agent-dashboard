const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const dir = process.env.AGENT_DASHBOARD_HOME || path.join(os.homedir(), '.agent-dashboard');
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });

// Token lives outside the repo; generated once. It is written to a temp file and hard-linked
// into place, so a concurrent reader never sees a partly written token and the first writer wins.
// Mode bits only bite on POSIX; on Windows the user-profile ACL is what protects it.
const tokenFile = path.join(dir, 'token');
if (!fs.existsSync(tokenFile)) {
  const temporary = `${tokenFile}.${process.pid}.${crypto.randomBytes(8).toString('hex')}.tmp`;
  fs.writeFileSync(temporary, crypto.randomBytes(24).toString('hex'), { mode: 0o600, flag: 'wx' });
  try {
    fs.linkSync(temporary, tokenFile);
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
  } finally {
    try { fs.unlinkSync(temporary); } catch {}
  }
}

module.exports = {
  dir,
  port: Number(process.env.AGENT_DASHBOARD_PORT) || 4777,
  token: fs.readFileSync(tokenFile, 'utf8').trim(),
  eventsFile: path.join(dir, 'events.jsonl'),
  rawFile: path.join(dir, 'hook-fields.jsonl'),
  retentionMs: 30 * 24 * 3600 * 1000,
};
