// Claude Code hook -> dashboard event. Prints nothing and always exits 0:
// any stdout could be read by Claude as a permission decision.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const cfg = require('./config');
const { post, account } = require('./post');

const TICKET = /\bCC-\d+\b/;

function map(p) {
  switch (p.hook_event_name) {
    case 'SessionStart': case 'UserPromptSubmit': case 'PreToolUse': case 'PostToolUse':
      return { state: 'running' };
    case 'PermissionRequest': return { state: 'waiting', reason: 'permission request' };
    case 'Notification': {
      const t = p.notification_type || '';
      if (/quota/i.test(t)) return { state: 'blocked', reason: p.message || t };
      if (t === 'permission_prompt') return { state: 'waiting', reason: 'permission prompt' };
      if (t === 'idle_prompt') return { state: 'waiting', reason: 'idle, waiting for input' };
      return {}; // unknown type: heartbeat only
    }
    case 'Stop': {
      // Agents declare these by starting their final message with a marker (see docs/agent-instructions.md).
      const msg = String(p.last_assistant_message || '').trim();
      const reason = msg.slice(0, 200);
      if (/^BLOCKED:/i.test(msg)) return { state: 'blocked', reason };
      if (/^NEEDS INPUT:/i.test(msg)) return { state: 'waiting', reason };
      return { state: 'reporting', reason };
    }
    case 'StopFailure': return { state: 'failed', reason: 'stop failure' };
    case 'SessionEnd': return { state: 'ended', reason: p.reason || '' };
    default: return null;
  }
}

function branchTicket(cwd) {
  try {
    const b = execFileSync('git', ['-C', cwd, 'rev-parse', '--abbrev-ref', 'HEAD'], { timeout: 500, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    return (b.match(TICKET) || [])[0] || null;
  } catch { return null; }
}

let input = '';
process.stdin.on('data', (c) => (input += c));
process.stdin.on('end', () => {
  try {
    const p = JSON.parse(input);
    // Probe log: field names and small enum values only, never prompts, tool input or replies.
    try {
      if (!fs.existsSync(cfg.rawFile) || fs.statSync(cfg.rawFile).size < 5e6) {
        const { tool_input, tool_response, prompt, last_assistant_message, ...rest } = p;
        fs.appendFileSync(cfg.rawFile, JSON.stringify({ ...rest, _keys: Object.keys(p) }) + '\n');
      }
    } catch {}
    const m = map(p);
    if (!m || p.agent_id) return process.exit(0); // unmapped event, or a subagent's
    let ticket = null;
    if (p.hook_event_name === 'UserPromptSubmit') ticket = (String(p.prompt || '').match(TICKET) || [])[0] || null;
    if (!ticket && ['SessionStart', 'UserPromptSubmit'].includes(p.hook_event_name)) ticket = branchTicket(p.cwd);
    post({ agent_id: p.session_id, tool: 'claude', account: account(), cwd: p.cwd,
      agent_name: path.basename(p.cwd || '') || p.session_id.slice(0, 8), ticket, ...m }, () => process.exit(0));
  } catch { process.exit(0); }
});
setTimeout(() => process.exit(0), 4000).unref();
