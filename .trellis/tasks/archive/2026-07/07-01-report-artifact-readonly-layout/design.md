# Design

## Boundaries

- Backend route boundary: `server/routes/artifacts.ts`
  - Read routes return existing database state only.
  - Refresh route owns directory scanning and artifact upsert.
- Frontend API boundary: `src/api/reports.ts`
  - `listArtifacts()` remains read-only.
  - Add or use a dedicated `refreshArtifacts()` client for explicit scans.
- Report workspace boundary: `src/features/reports/ReportWorkspace.tsx`
  - Initial load and artifact detail fetch use read-only calls.
  - User refresh button calls explicit refresh.
  - Artifact kind groups own only UI collapsed state.

## Data Flow

Initial report workspace load:

1. `ReportWorkspace` calls `listArtifacts()`.
2. `GET /api/artifacts` returns `listArtifacts()` from SQLite.
3. No report directory scan or artifact upsert runs.

Opening a report detail:

1. `ReportWorkspace` calls `getArtifact(id)`.
2. `GET /api/artifacts/:id` returns `getArtifact`, files, and evidence links from SQLite.
3. No report directory scan or artifact upsert runs.

Manual refresh:

1. User clicks "刷新".
2. `ReportWorkspace` calls `refreshArtifacts()`.
3. `POST /api/artifacts/refresh` runs `ingestReports()` and returns refreshed artifacts.

Workflow completion:

Existing runner/helper paths that explicitly ingest/bind generated report artifacts remain responsible for surfacing new reports after runs.

## UI Behavior

- `.artifact-list-panel` should be a grid with header/search/help/list rows.
- `.artifact-list` should use `min-height: 0` and `overflow: auto` instead of a viewport math max-height.
- Each artifact kind group heading becomes a button with an expand/collapse indicator and count.
- Groups are expanded by default.
- When `activeId` changes, the active report's group is automatically marked expanded.
- During search, collapsed groups still show group headings; users can expand the matching group. If an active item is selected from search, its group expands.
- Chat running feedback appears in the assistant message area:
  - `AppShell` passes `toolEvents` and `runStatus` into `ChatWorkspace`.
  - `ChatWorkspace` renders an inline activity panel while a run is pending or streaming.
  - The panel shows the latest running event, recent events, provider/model, and startup fallback text when no event has arrived.
  - The right rail is reserved for reports/artifacts; the run timeline is no longer rendered in `AppShell`.
- Report rail recent-report behavior:
  - If current-conversation artifacts are present, keep the current report card and conversation artifact list visible, and default-collapse the broader recent reports list.
  - If no current-conversation artifact is matched, keep the recent-report fallback list expanded so the user can still find existing reports.
- Assistant-ui chat surface:
  - `AppShell` keeps the existing `@ai-sdk/react` `useChat` transport and wraps it with `useAISDKRuntime` from `@assistant-ui/react-ai-sdk`.
  - The live chat workspace is rendered under `AssistantRuntimeProvider`; this lets `ChatWorkspace` use assistant-ui thread primitives without replacing the backend persistence, run recovery, cancel, retry, or report binding logic.
  - `ChatWorkspace` keeps the project-specific workflow command menu and Sorftime-oriented status copy, but the thread viewport, message anatomy, activity panel, and composer are restyled as a production chat thread.
  - Tests that render `ChatWorkspace` without `AppShell` may use the plain fallback wrapper so they do not need to construct a full assistant runtime.

## Compatibility

- Existing artifact DB schema is unchanged.
- Existing report paths and URL parameters are unchanged.
- If an artifact is missing from the DB until refresh, the explicit refresh button remains the intended recovery path.

## Trade-Offs

- Removing implicit scan means a newly copied report folder will not appear until explicit refresh or workflow completion ingestion. This is preferable because read APIs become predictable and do not mutate timestamps.
- Collapsible state is kept local to the component; persistence is unnecessary for this UI fix.
- Assistant-ui is used as a thread/runtime foundation rather than a full drop-in thread component because this app has custom command cards, persisted conversations, run cancellation, report binding, and tool-event activity that must remain under local control.
