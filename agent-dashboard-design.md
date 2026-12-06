# Agent Dashboard: Design (draft)

Status: draft from the requirements Q&A. Hook-dependent parts are marked **[verify]** until the hook research is reconciled (see the end).

## 1. Scope
- Agents: Claude Code and Cursor sessions, several accounts, one machine, many concurrent.
- Views: local web page + terminal view; desktop notifications.
- Jira: `yardi.atlassian.net`, project `CC`. Agents act as the user.
- History: 30 days, then pruned. Week = Mon-Sun, local time **[confirm; not yet answered]**.

## 2. Architecture (hybrid reporting)
```
agents (Claude/Cursor) --hooks/--> POST 127.0.0.1:PORT/events  (or append to events.jsonl)
                                         |
                                  collector -> SQLite (30d)
                                         |
        web UI (SSE) <---- API ----> terminal view, notifier
                                         |
          chief-of-staff (read-only: GET /api/summary) -> adds summaries/blockers
```
- Agents write status with a cheap mechanism only (no LLM tokens). The chief-of-staff only reads, so it does not burn limits.
- Collector binds to localhost, requires a shared token header.
- Claude Code: hooks can POST JSON to the collector directly (`http` handler). Hooks sit in `~/.claude/settings.json`; use a separate config dir per account (whether hooks are read from `CLAUDE_CONFIG_DIR` is unconfirmed: check with `/hooks`).
- Cursor: hooks are command-only, so the command runs `curl` (or a script) to POST the same event. Config in `~/.cursor/hooks.json` or project `.cursor/hooks.json`. One report says user-level hooks were not loaded in the CLI (2026.11.05, macOS): test on your version and fall back to project-level.
- Fallback for either: the hook appends a JSON line to a spool file that the collector tails.
- Neither tool has a heartbeat event, so "running" freshness comes from tool-use hooks (Claude: PreToolUse/PostToolUse; Cursor: before/after shell/MCP/file edit). A long single model turn with no tool calls can look stalled after 10 min.

## 3. Event schema
```json
{
  "ts": "ISO-8601",
  "agent_id": "session id",
  "agent_name": "human label",
  "tool": "claude|cursor",
  "account": "label of the account/config dir",
  "cwd": "path",
  "ticket": "CC-123|null",
  "state": "running|waiting|blocked|reporting|failed|ended",
  "reason": "free text, e.g. permission prompt, usage limit, missing access",
  "usage": {"model": "", "input": 0, "output": 0, "cache_read": 0, "cache_write": 0}
}
```
Any event doubles as a heartbeat.

## 4. States
| State | Meaning | Source |
|---|---|---|
| running | working | Claude: UserPromptSubmit, PreToolUse/PostToolUse. Cursor: beforeSubmitPrompt, shell/MCP/file-edit hooks |
| waiting | needs my input/approval | Claude: `Notification` (type permission_prompt fires ~6s after the prompt; idle_prompt ~60s after a reply) or `PermissionRequest` (immediate). A plain model question has no dedicated event (unconfirmed), so rely on idle_prompt or agent-declared. Cursor: no "needs input" event found; heuristic only (shell/MCP "before" with no "after") |
| blocked | usage limit, missing access, failing dependency | Claude: no documented "limit hit" event (only quota_auto_resume_* notifications); `StopFailure` exists, matcher values unconfirmed. Mostly agent-declared, or inferred from statusline `rate_limits` near 100% |
| reporting | delivered a result; ticket may still be open | Claude: `Stop`. Cursor: `stop` with status completed (IDE; unreliable in CLI) |
| failed | errored or session died without reporting | Claude: `StopFailure`, `SessionEnd` with no prior report. Cursor: `stop` with status error/aborted |
| stalled | **derived**: state = running and no event for 10 min | dashboard |

- waiting/blocked are exempt from stalled.
- A reporting agent whose ticket is not in a Done-category status is shown as "delivered, ticket open".
- Notify on: waiting, blocked, failed, stalled (desktop notification).

## 5. Tickets and "done"
- Commercial Caffeine work requires a ticket. No ticket: agent stops, state `waiting`, reason `needs ticket`.
- A ticket counts as Commercial Caffeine if it is in project `CC` and matches the epic `CC-39188` and/or has `[COMMERCIAL_CAFFEINE]` in the title. **Open: either signal (OR) or both (AND)?** Epic may change; make it configurable.
- Other work is ad-hoc: tracked and labelled separately in counts and cost, no Jira writes.
- Done = ticket status in Done, Closed or Resolved. Day/week counts use the Jira transition timestamp, not agent stop.
- Pending = open CC tickets assigned to me. Blockers = waiting + self-reported blocked + Jira blocked/linked + usage limit hit.

## 6. Jira writes
- Agents may comment, log work, and transition to any state.
- Every agent comment starts with `[agent: <name>]`. Transitions and worklogs also post a prefixed comment (they cannot be marked otherwise).
- Dashboard keeps an audit list of agent Jira actions (timestamp, ticket, action) so mistaken closes are visible.

## 7. Usage and cost
- Claude tokens: hook payloads do not carry usage. Documented sources are OpenTelemetry metrics (`claude_code.token.usage`) and the statusline JSON (`cost`, `model`). Transcript JSONL at `~/.claude/projects/<project>/<session>.jsonl` may contain per-message usage, but that is unconfirmed and the format is internal. Prefer the statusline or telemetry; inspect a real transcript before relying on it.
- Claude remaining limit: the statusline JSON has `rate_limits.five_hour` and `seven_day` (used %, reset time) for Pro/Max plans. Write it to a per-account file on each refresh. This is real data, not an estimate (appears only after the first API response).
- Dollar cost = tokens x configurable price table (API-equivalent estimate).
- Cursor: no per-request token data confirmed locally (local chat stores exist but are unverified). Team/Enterprise plans have an Admin API with usage events and daily usage. Individual/Pro plans have no documented API: scraping the web dashboard or manual entry. You use both: an Enterprise account (try the Admin API; needs an admin-issued key, so confirm access) and a Pro/Individual account (scraping the web dashboard or manual entry). The dashboard should tag each Cursor account with its plan type and show the data source.

## 8. Agent instructions (to put in CLAUDE.md / Cursor rules)
1. Emit a status event on start, on every state change, and on finish.
2. For Commercial Caffeine work, find the ticket key (user prompt, branch name); if none, stop and set `waiting: needs ticket`.
3. Prefix every Jira comment with `[agent: <name>]`.
4. If blocked (usage limit, access), emit `blocked` with a reason before stopping.
5. Never block on the dashboard being down: failures to report are ignored.

## 9. Dashboard layout (glance view)
Top: counts (running / waiting / blocked / failed / stalled). Left: agent table with ticket, state, age, last message. Right: pending tickets and blockers. Bottom: done today / this week (closed tickets), tokens and cost by account, estimated remaining limit per account.

## 10. Open items
- Epic vs title rule: OR or AND.
- Week boundary and time zone.
- Which agents act on which Atlassian credential; where it is stored.
- Decided: no Admin API key for the Enterprise account, so both Cursor accounts use dashboard scraping (cursor.com/dashboard, undocumented endpoints, your logged-in session). Risks: breaks when Cursor changes the page; scraping the Enterprise account may be against company policy (check); keep the session cookie local and never log it. Build it as a separate, optional collector with a manual-entry fallback.
- Decided: the existing `chief-of-staff` agent is the orchestrator. It gets a read-only summary endpoint (`GET /api/summary`) and instructions to read it instead of polling agents. Whether it should also write to the dashboard is not decided (current design: read-only).
- Hands-on checks still needed: `/hooks` with `CLAUDE_CONFIG_DIR` per account; real transcript contents; Cursor hooks on your installed IDE/CLI version (the research could not read Cursor's official docs; it used a third-party write-up and forum posts).
- Waiting-on-a-plain-question detection for both tools is a weak point; agent-declared `waiting` covers it.
