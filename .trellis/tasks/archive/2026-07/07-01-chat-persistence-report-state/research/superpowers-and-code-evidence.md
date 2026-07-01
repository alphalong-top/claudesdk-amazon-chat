# Superpowers migration and code evidence

## Superpowers artifacts read

- `docs/superpowers/plans/2026-06-25-amazonchat-workbench-rebuild.md`
  - Historical goal: persisted research workbench, AI SDK UI streaming, SQLite conversations/runs/artifacts, encrypted settings, report evidence links.
  - Status note says current shipped workbench uses AI SDK UI message streaming with custom domain UI instead of assistant-ui primitives.
- `docs/superpowers/plans/2026-06-25-report-settings-workspace-redesign.md`
  - Historical goal: keep chat mounted while opening reports/settings overlays.
  - Status note says report/settings workspace work was completed and deployed, including `evidence.json` generation.
- `docs/superpowers/plans/2026-06-10-codex-default-agent.md`
  - Historical goal: Codex default provider, Claude compatibility backend.
- `docs/superpowers/specs/2026-06-10-codex-default-agent-design.md`
  - Historical design for provider-neutral agent interface, Codex adapter, Claude adapter, and `AGENTS.md`.

These files are historical migration input only. New execution planning is now in `.trellis/tasks/`.

## Trellis state

- `.trellis/` exists.
- Current session active task after creation: `.trellis/tasks/07-01-chat-persistence-report-state`.
- Separate existing active bootstrap task: `.trellis/tasks/00-bootstrap-guidelines` is `in_progress` and should not be treated as this implementation target.

## Code evidence summary

- `server/agent-ui/chat-route.ts`
  - Creates or resolves conversation and appends user message before streaming.
  - Accumulates assistant text in memory.
  - Appends assistant message only in `finally`, causing refresh/interruption risk.
- `server/agents/codex-agent.ts` and `server/agents/claude-agent.ts`
  - Emit assistant content at assistant-message/text-block granularity in current code, not token-level deltas.
- `src/app/AppShell.tsx`
  - Activates conversation from `x-conversation-id`.
  - Refreshes conversations in `onFinish`, which can delay sidebar appearance during long runs.
- `src/features/chat/ChatWorkspace.tsx`
  - Assistant text rendered with `ReactMarkdown`.
  - Text parts are joined with an empty separator and trimmed.
- `src/features/reports/currentReport.ts`
  - Uses run/conversation ids first, then text/path heuristic, then latest fallback.
- `src/features/reports/ReportRail.tsx`
  - Current report CTA is tied to `current.matched`.
- `src/styles/theme.css`
  - Right rail and report rail use fixed grid heights and nested max-height calculations that can make report sections hard to reach.
- Sorftime naming:
  - `product-research` uses `keyword_extends`.
  - Sorftime reference docs and `keyword-research` use `keyword_related_words`.

## Recommended remaining product decision

Use server-side incremental assistant persistence with an upsert helper. Update SQLite on each assistant message/text-block event for the current adapters. Frontend message-body cache should not be required for correctness because normal refresh recovery must come from backend conversation storage.
