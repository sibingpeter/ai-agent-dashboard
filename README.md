# ai-agent-dashboard
This is a dashboard that will let the user keep on top of all the activities across the multiple ai agent sessions started and being worked on.

## Project work

Dashboard work is tracked in [GitHub Issues](https://github.com/sibingpeter/ai-agent-dashboard/issues). The [issue workflow](docs/github-issues-workflow.md) describes how to capture scope, progress, verification and handoffs. The [product map](docs/agent-dashboard-product-map.md) holds research and feature direction.

For coordinated work in Codex, Claude Code, or Cursor, ask to use **chief-of-staff** or **COS** followed by the task. The shared [agent instructions](AGENTS.md) identify the role and specialist workflows. Claude Code can also start the role with `claude --agent chief-of-staff`.

## v1
- `npm start` runs the collector on 127.0.0.1:4777; open http://127.0.0.1:4777 or run `npm run term`.
- Claude hooks (`src/hook.js`) and the status line (`src/statusline.js`) post to it. Token and event log live in `~/.agent-dashboard/`.
- Stalled = a *running* agent silent for 10 minutes. Events are kept 30 days.
- Cursor, chief-of-staff endpoint docs, and per-agent token counts are outside v1. `~/.agent-dashboard/hook-fields.jsonl` logs hook field names. If you ran the original probe, its `raw.jsonl` may still contain payload values.
- New event records retain allowlisted metadata and generic attention reasons. Details of live agent-declared blockers and input requests are kept in memory and shown in the dashboard and local API until replay or restart. Session names, paths and account labels are stored and displayed. Older event records are sanitized for the dashboard on replay, but remain on disk until retention removes them. Historical `raw.jsonl` and manual event-log backups are separate files and are not automatically pruned.

## Connect Claude Code

Merge the following into `~/.claude/settings.json` for the default profile or into
`settings.json` in each profile's `CLAUDE_CONFIG_DIR`. Replace the example paths
with the absolute paths to this checkout. On Windows, use forward slashes in
paths, such as `C:/code/ai-agent-dashboard/src/hook.js`. Keep any existing hook
entries when merging, and save your existing status-line command if you want to
restore it later.

```json
{
  "statusLine": {"type":"command","command":"node \"/absolute/path/to/ai-agent-dashboard/src/statusline.js\""},
  "hooks": {
    "SessionStart": [{"hooks":[{"type":"command","command":"node \"/absolute/path/to/ai-agent-dashboard/src/hook.js\""}]}],
    "UserPromptSubmit": [{"hooks":[{"type":"command","command":"node \"/absolute/path/to/ai-agent-dashboard/src/hook.js\""}]}],
    "PreToolUse": [{"hooks":[{"type":"command","command":"node \"/absolute/path/to/ai-agent-dashboard/src/hook.js\""}]}],
    "PostToolUse": [{"hooks":[{"type":"command","command":"node \"/absolute/path/to/ai-agent-dashboard/src/hook.js\""}]}],
    "PostToolUseFailure": [{"hooks":[{"type":"command","command":"node \"/absolute/path/to/ai-agent-dashboard/src/hook.js\""}]}],
    "PermissionRequest": [{"hooks":[{"type":"command","command":"node \"/absolute/path/to/ai-agent-dashboard/src/hook.js\""}]}],
    "Notification": [{"hooks":[{"type":"command","command":"node \"/absolute/path/to/ai-agent-dashboard/src/hook.js\""}]}],
    "Stop": [{"hooks":[{"type":"command","command":"node \"/absolute/path/to/ai-agent-dashboard/src/hook.js\""}]}],
    "StopFailure": [{"hooks":[{"type":"command","command":"node \"/absolute/path/to/ai-agent-dashboard/src/hook.js\""}]}],
    "SubagentStop": [{"hooks":[{"type":"command","command":"node \"/absolute/path/to/ai-agent-dashboard/src/hook.js\""}]}],
    "SessionEnd": [{"hooks":[{"type":"command","command":"node \"/absolute/path/to/ai-agent-dashboard/src/hook.js\""}]}]
  }
}
```

With the collector running, open a new Claude Code session in each configured
profile and submit a prompt. Each session should appear in the dashboard with
its profile label. Plan usage appears when Claude Code supplies it.

## Jira panel (read-only)
Create `~/.agent-dashboard/jira.json` yourself (the dashboard never creates credentials):
```json
{ "site": "yardi.atlassian.net", "email": "you@example.com", "token": "<Atlassian API token>", "epics": ["CC-39188"] }
```
Shows your open tickets under the listed epics that carry `[COMMERCIAL_CAFFEINE]` in the title, unresolved "blocked by" links, and tickets done today / this week (week starts Sunday). Refreshes every 2 minutes. Agent rules for Jira: `docs/agent-instructions.md`.
