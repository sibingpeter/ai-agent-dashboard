# GitHub Issues workflow

GitHub Issues is the shared work tracker for this dashboard. The [product map](agent-dashboard-product-map.md) records research and product direction. An issue records the current scope and progress of a discrete piece of dashboard work.

## Start work

1. If the user supplies an issue, read its description, acceptance criteria, comments and linked PRs. Check the repository and issue number before using it.
2. Otherwise, search open and relevant closed issues for the same work. Reuse the matching issue and note related work. If no issue exists, prepare or create one when the task authorizes GitHub changes. Continue the requested work if GitHub is unavailable or issue creation is outside the task's authorization, and report that the work is untracked.
3. Record the problem, desired outcome, acceptance criteria, relevant context and known dependencies. Keep the scope concrete enough to verify. Link the issue in the working notes and any related PR.
4. Check existing assignees, linked work and recent activity before coordinating concurrent work. Record ownership or handoffs when authorized.

## Keep the issue current

Post concise updates at meaningful milestones when the task authorizes issue updates. Include what changed, links to relevant branches, commits or PRs, validation results, decisions, blockers and the next action where applicable. Distinguish completed work from in-progress work and unverified claims. Avoid status-only noise and never post credentials or private session content.

Update acceptance criteria or scope when a decision changes them. Link related issues rather than duplicating their content. If an issue cannot be updated, report the blocker and preserve the update in the task report so it can be applied later.

## Finish and hand off

When a PR implements an issue, include its reference in the PR description. Use a GitHub closing keyword only when the PR fully satisfies the issue and closing on merge is intended. For partial work, link the issue without a closing keyword and identify what remains.

Record verification and remaining limitations before closing an issue. Close it only when its acceptance criteria are satisfied and the user has authorized the relevant GitHub changes. When work stops early, leave a handoff with the current status, evidence, blocker and next action.

## Access and coordination

Use the repository configured by the current checkout and verify issue and PR identities. Follow existing repository labels, milestones, assignees and project boards when they exist. Do not assume a specific label, board or permissions. External writes require authorization from the user's request or existing session context. Report permission failures without treating a failed write as completed.
