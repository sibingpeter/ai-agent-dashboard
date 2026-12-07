// Claude Code status line: forwards rate limits, cost and model to the dashboard, prints a short line.
const path = require('path');

let input = '';
process.stdin.on('data', (c) => (input += c));
process.stdin.on('end', () => {
  try {
    const s = JSON.parse(input);
    const rl = s.rate_limits || {};
    const pct = (w) => (rl[w] ? Math.round(rl[w].used_percentage) + '%' : '-');
    console.log(`5h ${pct('five_hour')} | 7d ${pct('seven_day')}`);
    if (!s.session_id) return process.exit(0);
    const { post, account, client } = require('./post'); // loaded here so a config failure cannot break the line above
    post({ agent_id: s.session_id, tool: 'claude', account: account(), client: client(), cwd: s.cwd,
      agent_name: path.basename(s.cwd || '') || s.session_id.slice(0, 8),
      session_name: typeof s.session_name === 'string' ? s.session_name.trim() || undefined : undefined,
      cost: s.cost && s.cost.total_cost_usd, model: s.model && (s.model.display_name || s.model.id),
      limits: rl.five_hour || rl.seven_day ? rl : undefined }, () => process.exit(0));
  } catch { process.exit(0); }
});
setTimeout(() => process.exit(0), 4000).unref();
