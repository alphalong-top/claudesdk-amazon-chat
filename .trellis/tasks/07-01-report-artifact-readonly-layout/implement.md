# Implementation Plan

## Steps

1. Backend API read-side cleanup
   - Remove `ingestReports()` calls from `GET /api/artifacts` and `GET /api/artifacts/:id`.
   - Keep `POST /api/artifacts/refresh` as the explicit scan/upsert entry point.
   - Add route-level tests that prove read routes do not call the refresh path and explicit refresh does.

2. Frontend API and report workspace refresh
   - Add `refreshArtifacts()` to `src/api/reports.ts`.
   - Update report workspace refresh button to call `refreshArtifacts()` instead of `listArtifacts()`.
   - Keep initial report list loading read-only.

3. Collapsible artifact groups
   - Add local collapsed/expanded state keyed by report kind.
   - Render group headings as buttons with `aria-expanded`.
   - Expand the active artifact's group automatically.
   - Add DOM tests for collapse/expand and active group visibility.

4. Sidebar layout containment
   - Convert `.artifact-list-panel` to grid rows and make `.artifact-list` a `min-height: 0` scroll container.
   - Remove brittle viewport `max-height` math.
   - Keep mobile behavior unchanged.

5. Inline chat activity feedback
   - Pass `toolEvents` into `ChatWorkspace`.
   - Render an assistant activity panel for pending/streaming runs using existing tool event summaries.
   - Remove `ToolTimeline` from `AppShell` so report rail gets the full right rail.
   - Update tests for inline progress and right rail layout.

6. Report rail recent-list collapse
   - Default-collapse "recent other reports" when current-conversation artifacts are already visible.
   - Keep the recent-report fallback expanded when no current-conversation artifact is matched.
   - Add DOM tests for the collapsed and fallback-expanded states.

7. Assistant-ui chat surface rebuild
   - Wrap the existing AI SDK chat helpers in `useAISDKRuntime` and `AssistantRuntimeProvider` from the already-installed assistant-ui packages.
   - Add an assistant-ui-enabled thread wrapper in `ChatWorkspace` using `ThreadPrimitive.Root`, `ThreadPrimitive.Viewport`, and a scroll-to-bottom affordance.
   - Restyle message rows, assistant/user bubbles, inline activity, welcome workflow cards, command menu, and composer controls so the main chat area visibly changes.
   - Keep existing send/stop/retry, slash command, streaming smoothing, and persistence behavior intact.
   - Add/update DOM tests for the assistant-ui thread shell and icon composer actions.

## Validation

- `npx tsx --test server/routes/artifacts.test.ts src/features/reports/ReportWorkspace.dom.test.tsx src/features/reports/ReportRail.dom.test.tsx src/features/reports/artifactPresentation.test.ts`
- `npx tsx --test src/features/chat/ChatWorkspace.dom.test.tsx src/app/AppShell.dom.test.tsx src/styles/rightRailLayout.test.ts`
- `npm run typecheck`
- `npm run build`
- Restart `amz-chat.service`
- `curl -sS http://127.0.0.1:3005/api/health`

## Rollback Points

- If route tests need too much harness work, test the route through a minimal Express app in `server/routes/artifacts.test.ts`.
- If collapsible UI state complicates URL restoration, active group auto-expansion takes priority over preserving collapsed state.
