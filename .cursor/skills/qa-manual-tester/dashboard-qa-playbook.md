# Dashboard QA playbook

Run `npm test` from the repository root for the existing automated suite. The normal collector and terminal commands are in README.md.

For isolated integration checks, create a temporary `AGENT_DASHBOARD_HOME`, choose a free `AGENT_DASHBOARD_PORT`, and start `src/server.js` with those settings. Exercise the real hook or status-line script and query `/api/agents` and `/api/summary`. Use the generated temporary token for authenticated events without printing it. Stop the test collector and remove its temporary data after the checks.

For UI changes, inspect the browser view with representative session states and check both empty and populated views. Exercise acknowledgment, snooze, reload and a new attention transition when those behaviors are affected. Inspect the terminal view when it shares the changed behavior.

Before using the existing collector, identify its listener and avoid modifying its event log for a synthetic test. If a change needs a restart, preserve existing data and report the restart. Report which client, account configuration and surface were actually exercised.
