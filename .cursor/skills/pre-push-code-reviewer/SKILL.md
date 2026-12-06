---
name: pre-push-code-reviewer
description: Review dashboard changes before a requested commit or push, including collector, hook, UI and Jira boundaries.
---

# Dashboard pre-push review

1. Read the task, repository-root AGENTS.md, the relevant specification and the complete intended diff. Include staged, unstaged and relevant untracked files. If a PR base is supplied, also review the branch diff against its merge base.
2. State the behavior or invariant protected by the change. Trace each changed entry point and its callers, including replay and older inputs where applicable.
3. Apply [review-checklist.md](review-checklist.md) to the affected areas. For each potential issue, identify a concrete triggering scenario and the affected user behavior. Check relevant failure, retry, concurrency and boundary cases.
4. Report actionable findings by severity with file and line, evidence and a regression check. Report tests run and areas that remain unverified. A failed or unavailable independent reviewer is an unverified check.
5. Resolve findings within the authorized task, run appropriate validation, and review affected paths again after substantive fixes. The caller owns commits, pushes and external review responses.

Use an independent reviewer when the user or applicable instructions request delegation. The review can also be performed directly by the working agent.
