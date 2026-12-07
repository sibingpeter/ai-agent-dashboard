// Terminal view: node src/term.js
const http = require('http');
const cfg = require('./config');
const age = (ms) => (ms < 60e3 ? Math.round(ms / 1e3) + 's' : ms < 3600e3 ? Math.round(ms / 60e3) + 'm' : Math.round(ms / 3600e3) + 'h');
const pad = (s, n) => String(s ?? '').slice(0, n).padEnd(n);

function draw() {
  http.get({ host: '127.0.0.1', port: cfg.port, path: '/api/agents' }, (res) => {
    let b = '';
    res.on('data', (c) => (b += c));
    res.on('end', () => {
      let d;
      try { d = JSON.parse(b); } catch {}
      if (res.statusCode !== 200 || !d || !Array.isArray(d.agents)) return process.stdout.write(`\x1Bcdashboard returned an unexpected response (HTTP ${res.statusCode})\n`);
      const accountWidth = d.agents.reduce((width, a) => Math.max(width, `${a.tool}/${a.account}`.length + 2), 12);
      const agentWidth = d.agents.reduce((width, a) => Math.max(width, String(a.agent_name ?? '').length + 2), 22);
      const out = ['AGENT DASHBOARD', '', pad('AGENT', agentWidth) + pad('ACCOUNT', accountWidth) + pad('TICKET', 10) + pad('STATE', 10) + pad('AGE', 6) + 'DETAIL'];
      const attention = d.agents.filter((a) => ['waiting', 'blocked', 'failed', 'stalled'].includes(a.state));
      out.unshift('NEEDS ATTENTION', ...(attention.length ? attention.map((a) => `${a.agent_name} | ${a.state} | ${a.reason || 'No detail available'} | ${age(d.now - a.last_ts)} | ${a.ticket || 'No ticket'} | Session ${a.agent_id}`) : ['No sessions need attention.']), '');
      d.agents.forEach((a) => out.push(pad(a.agent_name, agentWidth) + pad(`${a.tool}/${a.account}`, accountWidth) + pad(a.ticket || '-', 10) + pad(a.state, 10) + pad(age(d.now - a.last_ts), 6) + pad(a.reason, 40)));
      out.push('', Object.entries(d.limits).map(([k, l]) => `${k}: 5h ${l.five_hour ? Math.round(l.five_hour.used_percentage) + '%' : '-'} 7d ${l.seven_day ? Math.round(l.seven_day.used_percentage) + '%' : '-'}`).join(' | '));
      // Names, paths and reasons are untrusted: strip control characters so they cannot drive the terminal.
      process.stdout.write('\x1Bc' + out.map((line) => line.replace(/[\x00-\x1f\x7f-\x9f]/g, '')).join('\n') + '\n');
    });
  }).on('error', () => process.stdout.write('\x1Bcdashboard not running\n'));
}
draw();
setInterval(draw, 3000);
