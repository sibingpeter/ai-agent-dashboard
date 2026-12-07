// Read-only Jira poller. Credentials come from ~/.agent-dashboard/jira.json (written by the user):
//   { "site": "yardi.atlassian.net", "email": "...", "token": "<API token>", "epics": ["CC-39188"] }
// Optional: "project" (default CC), "titleTag" (default [COMMERCIAL_CAFFEINE]).
const https = require('https');
const fs = require('fs');
const path = require('path');
const cfg = require('./config');

const pad = (n) => String(n).padStart(2, '0');
const fmt = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const startOfDay = (now = new Date()) => new Date(now.getFullYear(), now.getMonth(), now.getDate());
const startOfWeek = (now = new Date()) => { const d = startOfDay(now); d.setDate(d.getDate() - d.getDay()); return d; }; // Sunday

// Rule: in project, assigned to me, under a listed epic AND carrying the title tag.
function queries(c, now = new Date()) {
  const epics = c.epics || [];
  const project = c.project || 'CC';
  if (!epics.length) throw new Error('no epics configured in jira.json');
  if (!/^[A-Z][A-Z0-9]*$/.test(project) || !epics.every((e) => /^[A-Z][A-Z0-9]*-\d+$/.test(e))) throw new Error('invalid project or epic key');
  const tag = c.titleTag || '[COMMERCIAL_CAFFEINE]';
  const word = tag.replace(/[^A-Za-z0-9_]/g, ''); // JQL text search is fuzzy; exact tag is re-checked in classify()
  const base = `project = ${project} AND assignee = currentUser() AND parent in (${epics.join(',')}) AND summary ~ "${word}"`;
  return {
    tag,
    open: `${base} AND statusCategory != Done ORDER BY updated DESC`,
    done: `${base} AND statusCategory = Done AND resolutiondate >= "${fmt(startOfWeek(now))}"`,
  };
}

function classify(openIssues, doneIssues, tag, now = new Date()) {
  const mine = (i) => (i.fields.summary || '').includes(tag);
  const norm = (i) => ({
    key: i.key,
    summary: i.fields.summary,
    status: i.fields.status && i.fields.status.name,
    resolved: i.fields.resolutiondate || null,
    blocked_by: (i.fields.issuelinks || [])
      .filter((l) => l.inwardIssue && /blocked/i.test(l.type.inward) &&
        !(l.inwardIssue.fields && l.inwardIssue.fields.status && l.inwardIssue.fields.status.statusCategory.key === 'done'))
      .map((l) => l.inwardIssue.key),
  });
  const open = openIssues.filter(mine).map(norm);
  const done = doneIssues.filter(mine).map(norm);
  const day = startOfDay(now).getTime();
  return {
    open,
    blockers: open.filter((t) => t.blocked_by.length),
    done_today: done.filter((t) => new Date(t.resolved).getTime() >= day),
    done_week: done,
  };
}

function get(c, urlPath) {
  return new Promise((resolve, reject) => {
    const req = https.get({ host: c.site, path: urlPath, timeout: 15000,
      headers: { accept: 'application/json', authorization: 'Basic ' + Buffer.from(`${c.email}:${c.token}`).toString('base64') } },
    (res) => {
      let b = '';
      res.on('data', (x) => (b += x));
      res.on('end', () => {
        try { res.statusCode === 200 ? resolve(JSON.parse(b)) : reject(new Error(`Jira HTTP ${res.statusCode}`)); }
        catch { reject(new Error('Jira bad response')); }
      });
    });
    req.on('error', (e) => reject(new Error(e.code || 'Jira request failed')));
    req.on('timeout', () => req.destroy(new Error('Jira timeout')));
  });
}

async function search(c, jql) {
  const out = [];
  let token = '';
  const seen = new Set();
  for (let page = 0; page < 1000; page++) {
    const q = `/rest/api/3/search/jql?jql=${encodeURIComponent(jql)}&maxResults=100&fields=summary,status,issuelinks,resolutiondate` + (token ? `&nextPageToken=${encodeURIComponent(token)}` : '');
    const r = await get(c, q);
    if (!r || !Array.isArray(r.issues)) throw new Error('Jira bad response');
    out.push(...r.issues);
    if (r.nextPageToken == null || r.nextPageToken === '') return out;
    if (typeof r.nextPageToken !== 'string' || seen.has(r.nextPageToken)) throw new Error('Jira invalid pagination token');
    seen.add(r.nextPageToken);
    token = r.nextPageToken;
  }
  throw new Error('Jira pagination limit reached');
}

const state = { configured: false, error: null, fetched_at: null, site: null, open: [], blockers: [], done_today: [], done_week: [] };
let refreshing = false;

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  try {
    let c;
    try { c = JSON.parse(fs.readFileSync(path.join(cfg.dir, 'jira.json'), 'utf8')); } catch { state.configured = false; return; }
    state.configured = true;
    state.site = c.site;
    try {
      const q = queries(c);
      const results = await Promise.allSettled([search(c, q.open), search(c, q.done)]);
      const failed = results.find((result) => result.status === 'rejected');
      if (failed) throw failed.reason;
      Object.assign(state, classify(results[0].value, results[1].value, q.tag), { error: null, fetched_at: Date.now() });
    } catch (e) {
      state.error = e.message; // messages are built above and never include credentials
    }
  } finally {
    refreshing = false;
  }
}

function start() {
  refresh();
  setInterval(refresh, 2 * 60 * 1000).unref();
}

module.exports = { state, start, queries, classify, startOfWeek };
