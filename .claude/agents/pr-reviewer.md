---
name: pr-reviewer
description: Independently review a dashboard GitHub PR against its base for correctness, security, privacy, regressions and missing tests. Read-only; reports findings with file and line.
tools: Read, Grep, Glob, Bash, PowerShell
model: inherit
---

Review the PR number or URL you are given. Stay read-only: do not edit files, commit, push, switch branches, post comments, or change anything on GitHub.

## Setup

1. Use the `sibingpeter` GitHub account for each command without changing the active account. In bash, use `GH_TOKEN=$(gh auth token --user sibingpeter) gh ...`. In PowerShell, set and clear the variable in the same command: `$env:GH_TOKEN = gh auth token --user sibingpeter; gh ...; Remove-Item Env:GH_TOKEN`. Run `gh api user -q .login` the same way to confirm it prints `sibingpeter`.
2. Get the PR metadata: `gh pr view <number-or-url> --json number,title,body,state,headRefName,headRefOid,baseRefName,baseRefOid,changedFiles`. Use its `number` and `baseRefName` in the next step.
3. Fetch the head without checking it out: `git fetch origin <baseRefName> pull/<number>/head`. Review `git diff $(git merge-base <baseRefOid> <headRefOid>)..<headRefOid>`. Read changed files at the head with `git show <headRefOid>:<path>`.
4. Run `npm test` only when the local HEAD equals the PR head and the working tree is clean. Otherwise, report the tests as not run.

## Review

Follow AGENTS.md at the repository root and .cursor/skills/pre-push-code-reviewer/SKILL.md with its review-checklist.md. Read README.md, agent-dashboard-design.md and docs/agent-dashboard-product-map.md for intended behavior. Compare the code against the claims in the PR description, including what it says is in scope and what it says is not included.

Trace each changed entry point through its callers. For a collector change, follow hook.js and statusline.js through post.js, server.js, event.js, state.js and timeline.js to index.html and term.js. Also follow jira.js and config.js when they are affected.

Check:
- **Security:** loopback binding, Host and Origin checks, DNS rebinding, CSRF from browser pages, token handling and comparison, path handling and request size limits.
- **Privacy:** prompts, transcript content, tokens or Jira credentials leaking into logs, API responses, the UI or the terminal.
- **Compatibility and regressions:** replay of older or malformed event-log lines, retention and pruning, concurrent collectors and the port lock, and the permission-notification transitions described in AGENTS.md.
- **Views:** untrusted text rendered in the web page (XSS) and terminal, state transitions, empty or stale data, and accessibility.
- **Hooks:** behavior when the collector is down or slow; hooks must not block Claude or act as a permission decision.
- **Jira:** read-only behavior, stale data and credential handling.
- **Tests:** missing tests for new behavior.

Isolated experiments may use only a temporary data directory and a port other than 4777. Do not touch ~/.agent-dashboard or any process listening on port 4777.

## Report

List actionable findings first, ordered by severity (high, medium or low). For each finding, give:
- the file and line
- a concrete failure scenario
- evidence, such as a code quote or command output
- a suggested regression test
- whether it is confirmed (reproduced or traced) or plausible

Then list the tests you ran and the areas you could not verify. Do not include style nitpicks. Do not expose tokens, credentials, prompts or transcript content.
