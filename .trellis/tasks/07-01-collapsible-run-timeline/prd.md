# Make run timeline collapsible

## Goal

Free up space for the right-side report/artifact area by making the "运行时间线" panel collapsible, while still keeping run status visible enough for users to notice active, failed, or completed agent work.

The user specifically wants this because the report area below the timeline is currently cramped and inconvenient to use.

## Background

Current right rail structure:

- `src/app/AppShell.tsx` renders `<ToolTimeline />` above `<ReportRail />` inside `.right-rail`.
- `src/styles/theme.css` defines `.right-rail` as a two-row grid:
  - first row: `minmax(0, 1fr)` for the timeline,
  - second row: `minmax(260px, 42vh)` for reports.
- `src/features/chat/ToolTimeline.tsx` always renders the heading, run summary, failure detail, and full event list.

This means the timeline consumes meaningful vertical space even when the user mainly needs report access.

## Requirements

### R1. Timeline can collapse to a compact header

Users must be able to collapse and expand "运行时间线" from the right rail.

- Collapsed state keeps the title, run status pill, and a compact event count visible.
- Expanded state shows the existing run summary, failure detail, and event list.
- The control must be discoverable and keyboard accessible.
- Default state should be collapsed to prioritize report/artifact space.
- If simple to implement without brittle state logic, running or failed runs may auto-expand or stay visibly emphasized; this enhancement is optional because manual expansion is acceptable.

### R2. Reports get more usable space when timeline is collapsed

Collapsing the timeline must materially increase the vertical space available to `ReportRail`.

- The collapsed timeline should have a stable compact height.
- The report panel should use the freed space instead of staying capped by the previous lower-row sizing.
- The right rail must still fit within the viewport without content spilling below the screen.

### R3. Important run state remains visible

Collapsing must not hide critical status completely.

- Running, failed, completed, cancelled, and idle status remain visible in the collapsed header.
- Failed runs should still make the failure state noticeable; the full error detail can remain inside the expanded content.
- New tool events should be reflected in the event count even while collapsed.

### R4. Keep scope narrow

This task should not redesign the entire workbench or report rail.

- Do not change backend chat/run persistence.
- Do not change artifact selection behavior.
- Do not introduce new global state unless local component state is insufficient.

## Acceptance Criteria

- [ ] "运行时间线" renders with an expand/collapse control.
- [ ] Collapsed timeline shows title, status, and event count without the full event list.
- [ ] Expanded timeline preserves the existing run summary, failed-run detail, empty state, and event rows.
- [ ] Timeline defaults to collapsed so the report rail has more room immediately.
- [ ] Collapsing the timeline gives the report rail more vertical space in the right rail layout.
- [ ] A DOM/unit test covers collapsed and expanded timeline behavior.
- [ ] A DOM/unit or layout-oriented test covers the right rail/report space behavior enough to prevent regressing to a fixed cramped report row.
- [ ] `npm run typecheck` passes.
- [ ] Relevant unit tests pass.

## Out of Scope

- Persisting the collapsed state across browser sessions unless explicitly requested.
- Reworking the report workbench or artifact list design.
- Changing live run/tool-event data contracts.

## Decisions

- Default behavior: timeline defaults to collapsed.
- Auto-expand on running/failed state is optional. Implement only if it stays simple and predictable; otherwise rely on manual expansion.
