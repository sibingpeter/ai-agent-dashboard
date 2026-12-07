// Claude Code hook -> dashboard event. Prints nothing and always exits 0:
// any stdout could be read by Claude as a permission decision.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const TICKET = /\bCC-\d+\b/;

function map(p) {
  switch (p.hook_event_name) {
    case 'SessionStart': return { state: 'idle' };
    case 'SubagentStop': return p.agent_id ? { state: 'running', permission_phase: 'actor_end' } : null;
    case 'UserPromptSubmit': return { state: 'running', permission_phase: 'prompt' };
    case 'PreToolUse':
      return { state: 'running', permission_phase: 'start' };
    case 'PostToolUse': case 'PostToolUseFailure':
      return { state: 'running', permission_phase: 'resolved' };
    case 'PermissionRequest': return { state: 'waiting', reason: 'permission request', permission_phase: 'request' };
    case 'Notification': {
      const t = p.notification_type || '';
      if (t === 'quota_auto_resume_fired') return { state: 'running' };
      if (t === 'permission_prompt') return { state: 'waiting', reason: 'permission request', permission_phase: 'notification' };
      return null;
    }
    case 'Stop': {
      // Agents declare these by starting their final message with a marker (see docs/agent-instructions.md).
      const msg = String(p.last_assistant_message || '').trim();
      const reason = msg.slice(0, 200);
      if (/^BLOCKED:/i.test(msg)) return { state: 'blocked', reason, turn_finished: true };
      if (/^NEEDS INPUT:/i.test(msg)) return { state: 'waiting', reason, turn_finished: true };
      return { state: 'reporting', reason, turn_finished: true };
    }
    case 'StopFailure':
      return p.error === 'rate_limit'
        ? { state: 'blocked', reason: 'rate limit', turn_finished: true }
        : { state: 'failed', reason: 'stop failure', turn_finished: true };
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
    const cfg = require('./config');
    const { post, account, client } = require('./post');
    // Record hook field names without saving payload values.
    try {
      if (!fs.existsSync(cfg.rawFile) || fs.statSync(cfg.rawFile).size < 5e6) {
        fs.appendFileSync(cfg.rawFile, JSON.stringify({ _keys: Object.keys(p) }) + '\n');
      }
    } catch {}
    const m = map(p);
    // A subagent's tool and permission events count as activity on its parent session; its
    // lifecycle events (stop, failure, start, end) must not finish or end the parent.
    if (!m || (p.agent_id && !m.permission_phase)) return process.exit(0);
    let ticket = null;
    if (p.hook_event_name === 'UserPromptSubmit') ticket = (String(p.prompt || '').match(TICKET) || [])[0] || null;
    if (!ticket && ['SessionStart', 'UserPromptSubmit'].includes(p.hook_event_name)) ticket = branchTicket(p.cwd);
    post({ agent_id: p.session_id, tool: 'claude', account: account(), client: client(), cwd: p.cwd,
      agent_name: path.basename(p.cwd || '') || p.session_id.slice(0, 8), ticket,
      actor_id: p.agent_id, tool_use_id: p.tool_use_id, ...m }, () => process.exit(0));
  } catch { process.exit(0); }
});
setTimeout(() => process.exit(0), 4000).unref();
