# Fix chat persistence and report workbench state

## Goal

Make AmazonChat web chat behave like a durable research workbench: a newly started research conversation should appear in the sidebar as soon as the server has accepted it, streamed assistant output should survive refreshes or interrupted runs, readable line breaks should be preserved in the chat transcript, and the report rail should only present reports that are actually tied to the active conversation as the current-session report.

## Background

The project has already been initialized with Trellis. This task is the Trellis replacement for the old Superpowers planning flow for the current chat/report-state bug set. Historical Superpowers artifacts were read as migration input only:

- `docs/superpowers/plans/2026-06-25-amazonchat-workbench-rebuild.md`
- `docs/superpowers/plans/2026-06-25-report-settings-workspace-redesign.md`
- `docs/superpowers/plans/2026-06-10-codex-default-agent.md`
- `docs/superpowers/specs/2026-06-10-codex-default-agent-design.md`

No new `docs/superpowers/plans/` execution plan should be created. Trellis task files under `.trellis/tasks/` are authoritative for this work. Matt skills may be used as methods (`grill-me`, `tdd`, `diagnose`) but not as the project task system.

## User-Reported Problems

1. Creating a new research conversation and sending a message does not immediately show a new sidebar history item.
2. After refreshing the page while a conversation is in progress, the left history card appears but AI answers disappear; only the user prompt remains.
3. Assistant replies render as a dense block without useful line breaks.
4. The assistant reported a Sorftime tool-name mismatch: docs say `keyword_related_words`, while product-research client code uses `keyword_extends`.
5. The bottom-right "报告与产物" panel can show "打开本次会话最新报告" from the previous conversation after a new conversation starts.
6. The "报告与产物" list can extend below the viewport so part of it is not visible.

## Confirmed Facts

- `/api/chat` creates or resolves the conversation, appends the user message, and returns `x-conversation-id` before streaming begins. Evidence: `server/agent-ui/chat-route.ts:187`, `server/agent-ui/chat-route.ts:189`, `server/agent-ui/chat-route.ts:207`.
- The frontend activates the conversation from `x-conversation-id`, but sidebar refresh currently happens in `useChat.onFinish`, so long-running turns do not immediately update the sidebar list. Evidence: `src/app/AppShell.tsx:114`, `src/app/AppShell.tsx:151`.
- Assistant text is accumulated in memory and persisted only once in the route `finally` block. Evidence: `server/agent-ui/chat-route.ts:202`, `server/agent-ui/chat-route.ts:235`, `server/agent-ui/chat-route.ts:333`.
- If the browser refreshes before the server reaches the final append, the persisted conversation can contain only the user message. This directly explains the reported "AI answer disappeared" behavior.
- `ChatWorkspace` renders assistant messages through `ReactMarkdown`, while `messageText()` joins text parts with an empty separator and trims the full message. Evidence: `src/features/chat/ChatWorkspace.tsx:8`, `src/features/chat/ChatWorkspace.tsx:28`.
- Backend display chunking preserves raw text, but it can split at punctuation/newline boundaries without adding paragraph structure. Evidence: `server/agent-ui/chat-route.ts:92`, `server/agent-ui/chat-route.ts:236`.
- Current Codex and Claude adapters emit assistant content at assistant-message/text-block granularity, not token-by-token deltas. Evidence: `server/agents/codex-agent.ts:130`, `server/agents/claude-agent.ts:100`.
- Current report selection prefers active `runId`, then active `conversationId`, then heuristic text/path matching, and otherwise returns the latest artifact with `matched=false`. Evidence: `src/features/reports/currentReport.ts:113`, `src/features/reports/currentReport.ts:119`, `src/features/reports/currentReport.ts:126`, `src/features/reports/currentReport.ts:144`.
- The report rail only shows the "打开本次会话最新报告" button when `current.matched` is true. Evidence: `src/features/reports/ReportRail.tsx:24`, `src/features/reports/ReportRail.tsx:41`.
- New conversation creation clears active conversation and messages but does not clear existing `reports`; report matching then depends on `selectCurrentReport()` not falsely matching stale artifacts. Evidence: `src/app/AppShell.tsx:274`, `src/app/AppShell.tsx:165`.
- The report rail has a fixed lower panel height and internal list max-height calculations that can leave content unreachable when several report sections are present. Evidence: `src/styles/theme.css:923`, `src/styles/theme.css:937`, `src/styles/theme.css:970`, `src/styles/theme.css:978`, `src/styles/theme.css:1106`.
- Sorftime naming is inconsistent across local project assets:
  - `product-research` instructions and client use `keyword_extends`. Evidence: `.agents/skills/product-research/SKILL.md:155`, `.agents/skills/product-research/scripts/api_client.py:398`, `.agents/skills/product-research/scripts/api_client.py:723`.
  - Sorftime reference docs and `keyword-research` instructions use `keyword_related_words`. Evidence: `.agents/skills/product-research/references/sorftime-mcp-api.md:315`, `.agents/skills/keyword-research/SKILL.md:159`.

## Requirements

### R1. Sidebar reflects new accepted conversations promptly

When a user sends the first message of a new draft and `/api/chat` returns `x-conversation-id`, the sidebar history should show the new conversation before the agent run finishes.

- The active conversation id, URL query, local active memory, and sidebar list must converge on the same conversation id.
- Long-running streams must not hide the current conversation until `onFinish`.
- Existing behavior that blank "新建调研" starts an unsaved draft remains valid until the user sends a message.

### R2. Streamed assistant output is durable during and after runs

Assistant text that has already been streamed to the browser must be persisted incrementally enough that a refresh or interrupted run can restore the visible answer up to the last saved chunk.

- A failed, cancelled, or browser-disconnected run must leave the conversation in a recoverable state with partial assistant text if any text was produced.
- The persisted assistant message should not create duplicate assistant rows for one run when normal completion happens.
- Metadata must keep the run linkage needed for report and run diagnostics.
- The backend must be responsible for durable conversation state; frontend message-body cache is not required for this task's correctness.
- Refreshing the browser must restore from backend state, not from a browser-only transcript cache.

### R3. Chat transcript preserves readable structure

Assistant replies should render as readable Markdown/paragraph text instead of a single dense wall of text.

- Newlines, paragraphs, bullet lists, tables, and code blocks generated by the agent should survive persistence and restoration.
- Frontend rendering should not collapse independent assistant chunks into one unbroken paragraph when chunk boundaries represent separate status updates.
- User messages should continue to preserve manually typed line breaks.

### R4. Sorftime keyword-extension naming mismatch is resolved

The project should have one documented, tested understanding of the keyword extension tool naming used by product-research and keyword-research.

- Determine the runtime-compatible tool name from local docs/scripts and, if implementation needs live verification, from Sorftime MCP without printing secrets.
- Align instructions, wrappers, and tests so agents no longer announce uncertainty about `keyword_related_words` vs `keyword_extends`.
- If both names are valid aliases, document precedence and fallback behavior.
- If only one name is valid, update the stale references and any affected client method/parameter names.

### R5. Report rail never labels a previous conversation report as current

The right rail must not show "打开本次会话最新报告" for an artifact from a previous conversation after the user starts or switches to a new conversation.

- Current-session report CTA appears only for artifacts bound to the active conversation/run or explicitly mentioned by the current conversation's assistant output.
- When a new blank draft is active, the rail should show a neutral pending/unmatched state and may still list recent reports under a clearly non-current heading.
- Switching conversations should reset run status and current report state enough that old run ids cannot leak into the selected report.

### R6. Report rail content remains reachable

The right rail report list must remain fully usable on common desktop and smaller browser heights.

- The panel should keep headings, current report state, conversation reports, recent reports, and provenance tags reachable via a clear scroll area.
- Content must not extend below the viewport without scrolling.
- Existing in-app report workspace behavior and deep links must remain intact.

## Acceptance Criteria

- [ ] Sending the first message in a new draft updates the sidebar with the new conversation before the streamed run finishes.
- [ ] Refreshing after assistant text has started streaming restores the user message plus saved assistant text rather than only the user message.
- [ ] Failed/cancelled runs persist partial assistant content with `runId` metadata and do not duplicate the final assistant response.
- [ ] Restored assistant messages render paragraphs/lists/newlines comparably to the streamed version.
- [ ] A regression test covers the incremental assistant persistence path in `/api/chat`.
- [ ] A frontend DOM or unit test covers prompt sidebar refresh after `x-conversation-id` is returned and before stream finish.
- [ ] `keyword_related_words` vs `keyword_extends` is resolved in project instructions/client code with focused tests or documented MCP evidence.
- [ ] Starting a new blank conversation or sending an unrelated new prompt does not show a previous conversation artifact as "打开本次会话最新报告".
- [ ] A report rail test covers stale artifact prevention for new/blank conversations.
- [ ] Report rail layout keeps all report sections reachable within the viewport; test coverage or a documented manual viewport check verifies this.
- [ ] `npm run typecheck` passes.
- [ ] `npm run build` passes.

## Constraints

- Do not delete or rewrite historical Superpowers artifacts during this task.
- Do not create any new `docs/superpowers/plans/` execution plans.
- Keep Trellis task artifacts as the source of truth for planning and status.
- Preserve secret rules from `AGENTS.md`: do not print API keys, Sorftime keys, stored secret values, `.mcp.json`, `.codex/config.toml`, or Basic Auth hashes.
- Do not invent Sorftime market data if MCP verification is unavailable.
- Run TypeScript verification after server/frontend changes.

## Out Of Scope

- Rebuilding the entire workbench UI.
- Migrating away from the current TypeScript/Express/Codex backend.
- Changing production Caddy configuration or Basic Auth.
- Replacing the report workspace with a standalone report reader.
- Reprocessing historical report folders unless needed for a focused local test.

## Open Questions

- None blocking. Decision: upsert one assistant message per run on first assistant text, then update it on each assistant message event. Do not debounce the current implementation path; add throttling only if a future adapter emits token-level deltas.
