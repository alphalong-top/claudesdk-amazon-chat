# Report And Settings Workspace Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make reports, source evidence, AI judgments, and settings usable inside the main AmazonChat workbench without losing the active chat context.

**Architecture:** Keep `AppShell` mounted as the persistent workbench. Open settings and reports as in-app overlays/panels rather than replacing the whole app route. Use artifact metadata, file roles, and evidence manifests to show report relationships and source provenance clearly; report generation changes will emit richer `evidence.json` in a later backend/reporting task.

**Tech Stack:** React 18, TypeScript, Express, SQLite artifact metadata, existing CSS in `src/styles/theme.css`, existing Markdown/HTML/JSON renderers.

**Implementation status (2026-06-25):** Completed and deployed on `amz-chat.service`. The report generation provenance task was pulled into this implementation instead of being deferred: product-research and category-selection now emit `evidence.json`, and category-selection report Markdown includes an explicit `证据与口径` section. The workbench uses AI SDK UI message streaming with a custom domain UI; assistant-ui remains installed but is not currently the rendered chat component because the custom workbench separates chat, run timeline, reports, and source evidence more directly.

## Global Constraints

- Web chat state must remain mounted when opening settings or reports from the main page.
- Existing deep links `/?workspace=reports` and `/?workspace=settings` must continue to work.
- Do not expose secret values; settings UI only shows `hasSecret` and masked previews.
- Report UI must distinguish `数据源`, `脚本统计`, and `AI 判断`.
- Existing report directories remain: `reports/`, `review-analysis-reports/`, `category-reports/`, `keyword-reports/`, `product-research-reports/`.
- Use focused tests for view-model logic and runtime routing behavior.

---

### Task 1: Persistent Settings Overlay

**Files:**
- Modify: `src/app/AppShell.tsx`
- Modify: `src/features/settings/SettingsPage.tsx`
- Modify: `src/styles/theme.css`
- Test: existing TypeScript checks

**Interfaces:**
- `SettingsPage` accepts optional `onClose?: () => void`.
- `AppShell` owns `settingsOpen: boolean` and renders a persistent settings button.

- [x] Add a settings button in the persistent workbench chrome.
- [x] Render `SettingsPage` inside a modal/sheet when opened from `AppShell`.
- [x] Keep `/?workspace=settings` as a direct route with a normal return link.
- [x] Verify opening/closing settings does not reset `useChat` messages.

### Task 2: Persistent Report Workspace Overlay

**Files:**
- Modify: `src/app/AppShell.tsx`
- Modify: `src/features/reports/ReportWorkspace.tsx`
- Modify: `src/features/reports/ReportRail.tsx`
- Modify: `src/styles/theme.css`

**Interfaces:**
- `ReportWorkspace` accepts optional `initialOpenPath?: string | null` and `onClose?: () => void`.
- `AppShell` owns `reportWorkspaceOpen` and `initialReportPath`.
- `ReportRail.onOpen(path)` opens the in-app workspace instead of a new browser tab.

- [x] Add an explicit `返回聊天` action to report workspace.
- [x] Open reports inside `AppShell` so chat state remains mounted.
- [x] Preserve deep-link report mode for `/?workspace=reports`.
- [x] Verify a report opened from the right rail can be closed back to the same chat screen.

### Task 3: Report Relationship View Model

**Files:**
- Create: `src/features/reports/artifactPresentation.ts`
- Create: `src/features/reports/artifactPresentation.test.ts`
- Modify: `src/features/reports/ReportWorkspace.tsx`

**Interfaces:**
- `artifactTitle(summary)` returns a readable title.
- `artifactMeta(summary, files?)` returns report kind, folder, file count, data count, evidence count, updated time.
- `fileRoleSummary(files)` returns counts by `main`, `dashboard`, `data`, `raw`, `evidence`, `attachment`.

- [x] Write tests for title cleanup, folder extraction, role counts, and evidence state.
- [x] Replace half-file-name list items with readable cards showing report kind, folder, updated time, and file/evidence counts.
- [x] Show selected artifact context above the reader.

### Task 4: Evidence And Source Reading Improvements

**Files:**
- Modify: `src/features/reports/EvidenceDrawer.tsx`
- Modify: `src/features/reports/SourceDataViewer.tsx`
- Modify: `src/features/reports/provenance.ts`
- Modify: `src/styles/theme.css`

**Interfaces:**
- Evidence cards show a provenance badge, claim text, source file, optional JSON path, and quote.
- Source viewer highlights selected JSON path when available.

- [x] Make empty evidence state explicit: old reports may not have structured evidence.
- [x] Make source files grouped by role and show readable filenames.
- [x] Add visual hierarchy for `数据源`, `脚本统计`, `AI 判断`.
- [x] Ensure clicking an evidence claim opens the source file/path.

### Task 5: Report Generation Provenance Contract

**Files:**
- Modify: `.agents/skills/product-research/SKILL.md`
- Modify: `.agents/skills/category-selection/SKILL.md`
- Modify: report generation scripts that emit final Markdown and data artifacts

**Interfaces:**
- Every new report folder should contain `evidence.json`.
- `evidence.json` has `claims[]` with `id`, `text`, `kind`, `sourceFilePath`, optional `jsonPath`, optional `quote`.

- [x] Update skill instructions so VOC summaries, barriers, scores, and decisions are marked as `agent_judgment` or `computed_metric`.
- [x] Update report scripts to emit source data paths and evidence manifest entries.
- [x] Add tests using sample output folders.
- [x] Verify report workspace displays evidence for newly generated reports.

### Task 6: Verification And Deployment

**Files:**
- Modify: `README.md`
- Modify: `AGENTS.md`

- [x] Run `npx tsx --test server/**/*.test.ts src/**/*.test.ts`.
- [x] Run `npm run typecheck`.
- [x] Run `npm run build`.
- [x] Restart `amz-chat.service`.
- [x] Verify `http://127.0.0.1:3005/api/health`.
- [x] Commit in logical batches.
