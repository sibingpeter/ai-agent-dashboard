---
name: qa-manual-tester
description: Execute a behavioral QA pass on changed dashboard flows, APIs, hooks, or session state.
---

# Dashboard behavioral QA

1. Read the task, affected code and repository-root AGENTS.md. Map the requested behavior to observable checks.
2. Exercise the normal path and relevant boundary cases. Use [dashboard-qa-playbook.md](dashboard-qa-playbook.md) for local test setup. Use isolated temporary data and a separate port for synthetic events.
3. Check errors and recovery relevant to the change, such as an unavailable collector, invalid token, missing fields, stale data, replay and session transitions. Check keyboard access and small screens for affected UI flows.
4. When feasible, validate the relevant installed Claude client with a real session. Identify the client and distinguish real events from simulated hook input. Preserve the user's data and avoid printing secrets or transcript content.
5. Report each executed case with input, expected and observed behavior and pass or fail. Name skipped cases and why. Include a verdict and unresolved failures.

Use an independent tester when the user or applicable instructions request delegation. The working agent can execute the checks directly.
