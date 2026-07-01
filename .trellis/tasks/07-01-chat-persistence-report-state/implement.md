# Implementation Plan

## Phase 0: Baseline and tests

- Inspect current dirty tree before editing code and avoid touching unrelated user changes.
- Add/adjust tests before implementation where practical:
  - backend chat route/repository test for incremental assistant message persistence and no duplicate final append,
  - frontend DOM test for sidebar update once `x-conversation-id` is received before stream finish,
  - current report selection test for new/blank conversation not matching previous artifacts,
  - report rail layout/rendering test for reachable sections,
  - Sorftime tool-name wrapper/docs test after deciding expected name behavior.

## Phase 1: Backend durable assistant persistence

- Add repository helper(s) in `server/db/repositories/conversations.ts`:
  - update message content by id, or
  - upsert assistant message by `{ conversationId, runId }`.
- Update `server/agent-ui/chat-route.ts` so the generated `assistantMessageId` is also the persisted message id if possible.
- Persist assistant text on first non-empty assistant chunk and update the same row on every assistant message/text-block event.
- Do not add debounce for the current adapters; revisit only if a future adapter emits token-level deltas.
- Ensure the final `finally` block does not append a duplicate assistant message if an incremental row exists.
- Preserve `metadata.runId`.
- Keep existing config validation and secret redaction unchanged.

## Phase 2: Frontend conversation/sidebar synchronization

- In `src/app/AppShell.tsx`, refresh or merge conversation list immediately after receiving `x-conversation-id`.
- Avoid waiting for `onFinish` to show a new sidebar card.
- Keep draft behavior for "新建调研" before first send.
- Ensure active id, local storage, URL query, and selected sidebar item stay consistent.

## Phase 3: Message readability

- Adjust `ChatWorkspace` message text assembly or display logic so assistant chunk boundaries and newlines do not collapse into dense text.
- Preserve Markdown rendering through `ReactMarkdown` + `remark-gfm`.
- Add CSS only if needed; avoid major visual redesign.

## Phase 4: Report-current selection and rail layout

- Tighten `selectCurrentReport()` to avoid heuristic-only current-session matches for blank/new conversations.
- Reset or ignore stale `runStatus`/report context after new draft creation and conversation switches.
- Adjust `ReportRail` structure/CSS so all report sections are scrollable within the right rail.
- Keep recent reports clearly labeled as non-current when unmatched.

## Phase 5: Sorftime keyword extension naming

- Determine whether `keyword_extends` and `keyword_related_words` are aliases or separate tool names.
- Update local docs/client/tests to remove ambiguity.
- Do not print API keys or raw MCP URLs.
- If live MCP is unavailable, document that implementation relies on local script contract and add a follow-up note rather than inventing live API facts.

## Phase 6: Verification

- Run focused tests changed by this task.
- Run `npm run typecheck`.
- Run `npm run build`.
- If server/frontend behavior is hard to validate through unit tests alone, run the local app and manually verify:
  - new conversation appears in sidebar during a slow stream,
  - refresh during stream restores partial assistant text,
  - report rail does not show a previous conversation artifact as current,
  - report list remains reachable at common viewport heights.

## Risk Points

- AI SDK streaming format is sensitive; keep stream event types unchanged.
- SQLite writes during streaming could become frequent if future adapters emit token deltas; use a helper that can later be debounced.
- Artifact matching heuristics must remain useful for older unbound reports mentioned by path, while not promoting unrelated old artifacts as current.
