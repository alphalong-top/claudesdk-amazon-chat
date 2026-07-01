# Design: chat persistence and report workbench state

## Scope

This task touches the web chat persistence path, workbench state synchronization, report selection/layout, and Sorftime keyword-extension naming instructions/client behavior. It should stay focused on the six user-reported defects in `prd.md`.

## Architecture

### Conversation and message persistence

Current flow:

1. `POST /api/chat` validates input and creates or resolves a conversation.
2. The route appends the user message.
3. The route streams assistant text to the AI SDK UI response.
4. The route appends one assistant message in `finally`.
5. The frontend refreshes the conversation list in `onFinish`.

Target flow:

1. Keep the draft conversation unsaved until the first user message is sent.
2. When `x-conversation-id` is received, activate the id and refresh/merge the sidebar list immediately.
3. On the backend, create or upsert a single assistant message for the active run as text arrives.
4. On normal completion, finalize that same assistant message instead of appending a duplicate row.
5. On failure/cancellation/disconnect, preserve any assistant text already written.

### Persistence contract

Add repository support for updating a persisted message or upserting an assistant message by stable metadata:

- Stable identity: `{ conversationId, role: "assistant", metadata.runId }`.
- Upsert behavior: create the assistant message on first non-empty assistant text, then update its content as text grows.
- Final behavior: no extra assistant append if an upserted assistant message exists.

If querying JSON metadata in SQLite/Drizzle is awkward, use the known assistant message id generated in `chat-route.ts` and add a repository update helper keyed by message id. This is simpler and deterministic for one run.

### Message formatting

The backend should preserve the exact assistant text content. Formatting fixes should avoid inventing analysis content. The frontend can improve display by:

- joining text parts with newline separators when appropriate,
- not trimming internal paragraph structure,
- rendering assistant text through Markdown as it already does,
- adding fallback paragraph separation when agent adapters emit independent status chunks with no newline between them.

Do not add server-side truncation or mutate report paths/titles.

### Refresh durability

Refresh durability should be a backend guarantee. The browser receives streamed UI events, but those events are not durable unless the server writes them to the conversation store. A page refresh can close the active HTTP stream and the UI state disappears; after reload the frontend can only restore what `/api/conversations/:id` returns from SQLite.

Therefore, correctness requires backend persistence during streaming:

- Create or upsert the assistant message as soon as assistant text exists.
- Update the same persisted message on every assistant message/text-block event.
- Mark failed/cancelled runs without deleting already persisted assistant text.
- Keep final append idempotent so a completed run has one assistant row, not duplicates.

Frontend message-body cache is intentionally not part of the core design. It can be considered later for offline polish, but it must not be needed to restore a normal refreshed web session.

Current provider adapters emit assistant content at coarse assistant-message/text-block granularity rather than token-by-token deltas, so direct SQLite update per assistant event is the preferred implementation. Do not add a debounce in this task. If a future adapter emits token-level deltas, add a server-side throttle then.

### Report selection state

`selectCurrentReport()` should be conservative:

- Active `runId` match: current-session.
- Active `conversationId` match: current-session.
- Explicit path mentioned in assistant output after the latest user message: current-session.
- Heuristic token matching without a database/run/path link should not be enough to label a report as current for a new or unrelated conversation.

The right rail can still list recent artifacts as non-current. The CTA copy "打开本次会话最新报告" should only appear when `matched=true` for the conservative criteria.

Starting a new blank draft must reset:

- `runStatus`
- `toolEvents`
- chat messages
- active conversation id
- any current-session report CTA derived from old run/conversation state

### Report rail layout

The report rail should use one internal vertical scroll container or grid row that can shrink without pushing content outside the viewport. Headings and provenance tags should remain reachable. Avoid nested cards or major visual redesign.

Likely CSS direction:

- Make `.report-rail` a grid/flex column with `min-height: 0`.
- Put current card, conversation list, recent list, and provenance note inside scrollable regions with explicit `min-height: 0`.
- Avoid `max-height: calc(100% - 150px)` assumptions that fail when extra sections appear.

### Sorftime keyword-extension tool naming

Local evidence shows:

- `product-research` uses `keyword_extends` and argument shape `{"keywordSupportSite": site, "keyword": keyword}` in `api_client.py`.
- Sorftime reference docs and `keyword-research` use `keyword_related_words` with `{"amzSite": site, "searchKeyword": keyword}`.

Implementation should resolve this through the least risky path:

1. Prefer tests around local wrapper behavior first.
2. If live MCP verification is necessary, call Sorftime without printing keys or raw secret URLs.
3. Align skill docs and scripts after the runtime-compatible tool name/alias behavior is known.

If both APIs are valid, product-research can use `keyword_extends` while keyword-research uses `keyword_related_words`, but the docs must explicitly say they are different Sorftime endpoints or aliases. If not, fix stale names.

## Data Flow

```text
ChatWorkspace submit
  -> useChat DefaultChatTransport
  -> POST /api/chat
  -> create conversation + append user
  -> response headers x-conversation-id / x-run-id
  -> frontend activates id + refreshes sidebar
  -> AgentSession yields assistant chunks
  -> backend streams text-delta and upserts assistant message
  -> frontend renders stream
  -> refresh/load conversation
  -> getConversation returns user + partial/final assistant
```

Report flow:

```text
Agent run completes
  -> bind newly generated artifacts to conversation/run
  -> frontend refreshReports
  -> selectCurrentReport(conversationId, runId, messages)
  -> ReportRail shows current CTA only for bound or explicit-path artifacts
```

## Compatibility

- Existing persisted conversations without assistant partial metadata continue to load.
- Existing artifacts with null `conversationId` remain listed as recent reports, not current-session unless explicitly referenced by the current conversation.
- Existing tests for report deep links and report workspace overlays should remain valid.

## Rollback

- Persistence helper changes are local to conversation repository and chat route.
- If incremental persistence causes duplicated messages, rollback by disabling upsert calls and keeping final append while retaining tests to expose the issue.
- Report selection can be rolled back independently from chat persistence.
