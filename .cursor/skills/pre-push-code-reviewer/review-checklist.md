# Dashboard review checklist

- **Scope**: The diff and user-visible behavior match the task. Check all callers and existing data formats.
- **Collector**: Loopback binding, host validation, token authentication, request limits and errors remain correct. Check replay, retention, partial writes, duplicate or reordered events, and multiple sessions.
- **Hooks and status line**: Reporting failures leave Claude usable. Hook stdout and exit behavior remain compatible with Claude. Check delayed, missing and older payload fields, session identity and timestamps.
- **State**: Waiting, running, stalled, blocked, reporting and ended transitions reflect available evidence. A usage update must not mask inactivity. A new attention transition must not inherit an old dismissal.
- **Views**: Web and terminal agree with API state. Check empty and stale data, escaping, keyboard access, notifications, reloads and compact displays.
- **Jira**: Preserve read-only behavior and distinguish unavailable or stale results from current data. Keep tokens and sensitive event content out of output and logs.
- **Validation**: Run the relevant automated checks and normal entry points. Identify missing live-client coverage and any limitation in the evidence.
