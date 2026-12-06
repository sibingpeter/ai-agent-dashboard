# Instructions for agents (paste into CLAUDE.md or Cursor rules)

## Status
Status is reported automatically by hooks. To declare a state when you stop, start your final message with a marker:
- `NEEDS INPUT: <what you need from me>` when you are waiting on a decision, approval or answer.
- `BLOCKED: <reason>` when you cannot continue (usage limit, missing access, failing dependency).
- Anything else is shown as "reporting" (delivered a result). The ticket stays open until it is closed in Jira.

## Commercial Caffeine work requires a Jira ticket
- Work in the Commercial Caffeine project (Jira project `CC`) must have a ticket key (e.g. `CC-123`). Take it from my prompt or the git branch name.
- No ticket: stop and reply `NEEDS INPUT: need a CC ticket for this work`. Do not create tickets yourself.
- Work outside Commercial Caffeine needs no ticket; do not write to Jira for it.

## Jira writes (you act as me)
- Every comment you post starts with `[agent: <your name>]`.
- You may comment, log work, and transition tickets. Each transition and each worklog is accompanied by a prefixed comment saying what you did and why, so it can be told apart from my own actions.
- Never close a ticket unless the work is verified complete.
