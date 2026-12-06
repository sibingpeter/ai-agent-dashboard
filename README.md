# ai-agent-dashboard
This is a dashboard that will let the user keep on top of all the activities across the multiple ai agent sessions started and being worked on.

## v1 (Claude Code only)
- `npm start` runs the collector on 127.0.0.1:4777; open http://127.0.0.1:4777 or run `npm run term`.
- Claude hooks (`src/hook.js`) and the status line (`src/statusline.js`) post to it. Token and event log live in `~/.agent-dashboard/`.
- Stalled = a *running* agent silent for 10 minutes. Events are kept 30 days.
- Not yet built: Jira, Cursor, done-today/week, chief-of-staff docs, token counts per agent. `~/.agent-dashboard/raw.jsonl` logs hook field names to verify the real payloads.
