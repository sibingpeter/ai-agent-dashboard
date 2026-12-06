# AI agent dashboard

Read the relevant code and README.md before changing behavior. Use docs/agent-dashboard-product-map.md when planning dashboard features. Follow the user's scope and instructions.

Use GitHub Issues to coordinate dashboard work. Search for an existing issue and follow docs/github-issues-workflow.md for scope, milestones, handoffs and completion. Respect the user's authorization for GitHub writes and continue local work when issue access is unavailable.

Run standalone GitHub tasks, such as PR and issue reads, comments, description edits and `gh` operations, on a lightweight model where the tool supports model selection; in Claude Code, delegate them to a subagent with `model: "haiku"`. Give it the exact command or content, and keep review and analysis on the main model. Review roles such as pr-reviewer and copilot-triage run their own read-only `gh` queries.

Use the GitHub account `sibingpeter` for this project and repository. Verify the account before GitHub operations; select its credentials for the command without changing the user's global active account. Preserve normal authorization requirements for external writes.

## Project agent roles

When the user asks for a role by name, read and follow its instructions below. These role files are shared instructions that Codex and other agents can read; their frontmatter does not change the current client's tools or permissions.

- **chief-of-staff** or **COS**: .claude/agents/chief-of-staff.md for coordination and integration.
- **copilot-triage**: .claude/agents/copilot-triage.md for read-only PR feedback triage.
- **env-verifier**: .claude/agents/env-verifier.md for local environment and session checks.
- **prepush-reviewer**: .claude/agents/prepush-reviewer.md for a read-only change review.
- **pr-reviewer**: .claude/agents/pr-reviewer.md for an independent read-only review of a GitHub PR against its base.

Use available delegation tools when delegation is authorized and supported. Otherwise perform the requested role directly, and report any checks that require unavailable capabilities.

For project tasks, use the chief-of-staff role as orchestrator and delegate suitable independent work to relevant subagents. Use an existing orchestrator when available, or create one when supported. Give each subagent a clear scope and integrate and verify its results. If orchestration or subagents are unavailable, report that limitation and continue the work directly.

Trace event changes from Claude hooks or status line through the collector, replay, API, browser and terminal as applicable. Preserve compatibility with existing event logs. Run the relevant checks, including `npm test` for application changes, and report what was verified.

The collector uses port 4777 by default and stores data under `~/.agent-dashboard/`. Before restarting it, identify the listening process and preserve the user's sessions and data. Avoid exposing tokens, Jira credentials, prompts, or transcript content in output.

Collector instances sharing a data directory use a directory-derived localhost port as a lock. A port collision can prevent startup; check the reported lock error and the listener before changing anything. When changing the lock or retention, verify exclusion across different collector ports and lock release after process exit using isolated data.

Claude permission notifications lack a tool identifier. After a resolved request, a notification may be delayed or indicate a new wait, so the dashboard shows it as a possible permission request. Check both notification-only waits and new requests after resolution when changing these transitions, and report the limits of any live-client verification.

## Review and GitHub

Before every push, have an independent subagent perform a complete, thorough review of the changes being pushed against the request. Include the branch diff against the PR base when known, plus relevant staged, unstaged and untracked changes. Give the reviewer the intended scope and ask it to trace changed behavior through its callers. Resolve actionable findings and review substantive fixes before pushing. If an independent subagent is unavailable or its review fails, report the unverified review and do not push until the user decides how to proceed.

- Collector and hooks: check loopback binding, token checks, older event replay, retention, session identity, failure handling and agent continuity.
- Views: check state transitions, empty and stale data, attention notifications, accessibility and untrusted text.
- Jira: check read-only behavior, stale data and credential handling.

Run appropriate tests and report actionable findings with the file, failure scenario and evidence. Fix issues within the authorized task and identify remaining verification gaps.

Provide proof of completed work in the final report. Choose evidence appropriate to the change, such as screenshots for visual behavior, test results, command output, links to the changed artifact, or observed API responses. State what the evidence verifies and any material gaps. Protect credentials and private session content in shared evidence.

After completing work, recommend the next relevant step in the final report.

For the pre-push review, use .cursor/skills/pre-push-code-reviewer/SKILL.md. For a behavioral QA pass, use .cursor/skills/qa-manual-tester/SKILL.md. These project workflows can be read by Claude, Cursor, Codex and other agents.

When asked to triage PR feedback, identify the current head and base. Read review summaries, inline comments, unresolved threads and relevant issue comments, paginating results. Check whether each review applies to the current head. Evaluate findings against the code, and report inaccessible feedback and outstanding checks. When authorized to respond, explain the resolution and commit in addressed threads and resolve them as appropriate.

## Jira

Use the user's task and project context to determine whether a Jira issue applies. When a ticket is supplied, check its requirements before implementing and include its key in relevant task notes or PR context. Dashboard work can be ad hoc when no ticket is specified.

The dashboard's Jira integration is read-only. For Commercial Caffeine work, follow the ticket and docs/agent-instructions.md. Carry out Jira comments, transitions, worklogs or ticket creation only when authorized. Verify the outcome and protect credentials.
