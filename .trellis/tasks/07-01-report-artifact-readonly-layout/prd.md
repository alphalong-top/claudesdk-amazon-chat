# Fix report artifact refresh and report workspace layout

## Goal

Reading or opening historical report artifacts must be a read-only operation. The report workspace should also keep the artifact package list usable within the viewport and let users collapse report-kind groups to recover space.

## Background

- The current artifact API has unexpected write side effects:
  - `GET /api/artifacts` calls `ingestReports()` before returning `listArtifacts()`.
  - `GET /api/artifacts/:id` calls `ingestReports()` before returning artifact detail.
  - `ingestReports()` calls `upsertArtifact()`, and existing rows update `artifacts.updatedAt`.
- This made opening an old report appear to update its timestamp. The display timestamp has already been changed to use workflow run dates, but the read-path write side effect remains.
- The report workspace left sidebar uses a fixed `max-height: calc(100vh - 150px)` for `.artifact-list`; with the surrounding header/search/help text, the list can extend below the viewport.
- Report artifact groups are always expanded, so long report histories consume too much vertical space.

## Requirements

- R1. `GET /api/artifacts` must be read-only: it returns the current artifact index from SQLite without scanning report directories or writing artifact rows.
- R2. `GET /api/artifacts/:id` must be read-only: it returns the artifact detail from SQLite without scanning report directories or writing artifact rows.
- R3. Explicit artifact refresh remains available through `POST /api/artifacts/refresh`, and UI refresh controls should use that endpoint when the user intentionally requests a rescan.
- R4. Existing workflow completion paths that need to discover newly generated reports must still explicitly ingest/bind reports; new reports should continue appearing after runs complete.
- R5. The report workspace artifact sidebar must fit within the viewport; the artifact package list should scroll inside the sidebar instead of extending below the screen.
- R6. Report-kind groups in the artifact sidebar must be collapsible/expandable, with a clear control per group.
- R7. Collapsed state should be ergonomic:
  - Groups are expanded by default initially.
  - A group containing the active report should remain or become expanded so the selected item is visible.
  - Search results should remain discoverable.
- R8. Do not delete historical report files or rewrite existing report contents.
- R9. Long-running chat sessions must show current agent activity inside the active assistant message area, using available run status and tool events.
- R10. The right-side run timeline must not be the primary progress feedback surface; report/artifact space should not be consumed by a timeline panel.
- R11. When the report rail already shows current-conversation artifacts, the "recent other reports" list should default collapsed so the current report package area keeps vertical space. When there is no current-conversation artifact, the recent-report fallback should remain visible by default.
- R12. The main chat surface should use the existing open-source `@assistant-ui/react` runtime/primitives where compatible with the current AI SDK chat transport, and the visible chat/message/composer layout should move from the homegrown plain bubble layout toward a production chat thread pattern.

## Acceptance Criteria

- [x] Opening an existing report through the report workspace does not call `ingestReports()` on `GET /api/artifacts` or `GET /api/artifacts/:id`.
- [x] The "刷新" control in the report workspace uses the explicit refresh endpoint and still updates the artifact list.
- [x] Tests cover read-only artifact API behavior and explicit refresh behavior.
- [x] Tests cover collapsible report-kind groups and active group visibility.
- [x] The artifact sidebar uses grid/flex sizing with `min-height: 0` so its list scrolls inside the viewport.
- [x] Running chat sessions show an inline activity panel with the current/recent tool event summary.
- [x] The AppShell no longer renders the right-side run timeline; the right rail is dedicated to reports/artifacts.
- [x] With current-conversation artifacts present, the report rail collapses "recent other reports" by default and expands it on user click.
- [x] Without current-conversation artifacts, the fallback recent-report list remains visible by default.
- [x] The live AppShell wraps the AI SDK chat helpers with assistant-ui runtime support and renders the main message viewport through assistant-ui thread primitives.
- [x] The chat message and composer UI are visibly restyled as a full thread experience: avatars/roles, readable assistant markdown, inline activity state, a stronger floating composer, and icon send/stop controls.
- [x] `npm run typecheck` and `npm run build` pass.

## Out Of Scope

- Changing the report generation directory structure.
- Migrating existing artifact database rows.
- Adding a new standalone report reader outside the current artifact workbench.
