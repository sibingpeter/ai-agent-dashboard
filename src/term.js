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
      const d = JSON.parse(b);
      const out = ['AGENT DASHBOARD', '', pad('AGENT', 22) + pad('ACCOUNT', 12) + pad('TICKET', 10) + pad('STATE', 10) + pad('AGE', 6) + 'DETAIL'];
      d.agents.forEach((a) => out.push(pad(a.agent_name, 22) + pad(`${a.tool}/${a.account}`, 12) + pad(a.ticket || '-', 10) + pad(a.state, 10) + pad(age(d.now - a.last_ts), 6) + pad(a.reason, 40)));
      out.push('', Object.entries(d.limits).map(([k, l]) => `${k}: 5h ${l.five_hour ? Math.round(l.five_hour.used_percentage) + '%' : '-'} 7d ${l.seven_day ? Math.round(l.seven_day.used_percentage) + '%' : '-'}`).join(' | '));
      process.stdout.write('\x1Bc' + out.join('\n') + '\n');
    });
  }).on('error', () => process.stdout.write('\x1Bcdashboard not running\n'));
}
draw();
setInterval(draw, 3000);
