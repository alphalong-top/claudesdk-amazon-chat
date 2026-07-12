# Database Guidelines

> Database patterns and conventions for this project.

---

## Overview

The backend stores workbench conversations, messages, runs, tool events, artifacts, settings, and encrypted secrets in SQLite through Drizzle ORM.

Conversation state is the durable source of truth for the web chat UI. Browser state may mirror it, but a page refresh must restore visible chat content from SQLite.

---

## Query Patterns

- Repository helpers in `server/db/repositories/` own table access for their domain.
- Message updates that are part of a streaming run must be keyed by both `messages.id` and `messages.conversationId`.
- Store message metadata as JSON in `metadataJson`; assistant messages created by agent runs must include `metadata.runId`.

---

## Scenario: Durable Streaming Assistant Messages

### 1. Scope / Trigger

- Trigger: `/api/chat` streams assistant output over an HTTP response while persisting conversations in SQLite.
- Risk: if assistant text is only appended after the run finishes, refresh/cancel/disconnect can leave the conversation with only the user prompt.
- Rule: persist assistant text incrementally on the server. Do not rely on frontend transcript cache for correctness.

### 2. Signatures

- Repository append:
  - `appendMessage(input: { conversationId: string; role: MessageRole; content: string; metadata?: Record<string, unknown> }): MessageDto`
- Repository upsert:
  - `upsertMessage(input: { id: string; conversationId: string; role: MessageRole; content: string; metadata?: Record<string, unknown> }): MessageDto`
- Chat-route persistence:
  - `persistAssistantMessage(input: { messageId: string; conversationId: string; runId: string; content: string }): MessageDto | null`

### 3. Contracts

- `messageId` is generated once per assistant run and sent as the AI SDK `start.messageId`.
- The persisted assistant row uses the same `messageId`.
- The stable database identity is `messages.id + messages.conversationId`.
- The persisted assistant row must have:
  - `role = "assistant"`
  - `content = latest non-empty assistant text`
  - `metadataJson.runId = current run id`
- The conversation `updatedAt` is refreshed on every insert/update so the sidebar can sort active work correctly.

### 4. Validation & Error Matrix

- Empty or whitespace-only assistant content -> return `null`; do not insert an empty assistant row.
- Existing `messages.id` with same `conversationId` -> update content and metadata.
- Existing `messages.id` with different `conversationId` -> throw `Message id belongs to a different conversation`.
- Missing row after insert/update -> throw `Message not found after upsert`.
- Run fails, is cancelled, or the stream disconnects after text was produced -> keep the latest persisted assistant content.

### 5. Good/Base/Bad Cases

- Good: first assistant event inserts one row; later events update that row; normal completion still has one assistant message.
- Base: no assistant text was produced; no assistant message row is created.
- Bad: append one assistant row per event, because refresh shows duplicated assistant messages.
- Bad: append only in `finally`, because refresh during a long run loses visible assistant text.
- Bad: update by message id alone, because an accidental id collision could mutate another conversation.

### 6. Tests Required

- Repository test: repeated `upsertMessage()` calls with the same id/conversation update one assistant row.
- Repository test: same message id with a different conversation is rejected and does not overwrite the original row.
- Chat-route helper test: `persistAssistantMessage()` writes one assistant row with `metadata.runId`.
- Route/regression test when feasible: stream partial assistant text, refresh/load the conversation, and assert partial text is returned from backend storage.

### 7. Wrong vs Correct

#### Wrong

```ts
if (assistantText.trim()) {
  appendMessage({
    conversationId,
    role: "assistant",
    content: assistantText.trim(),
    metadata: { runId },
  });
}
```

#### Correct

```ts
persistAssistantMessage({
  messageId: assistantMessageId,
  conversationId,
  runId,
  content: assistantText,
});
```

The correct form updates one durable assistant message during the stream instead of waiting for finalization.

## Scenario: Report Artifact Read APIs Are Side-Effect Free

### 1. Scope / Trigger

- Trigger: routes under `/api/artifacts` expose report artifact lists, details, and files while the artifact index is stored in SQLite and report files live on disk.
- Risk: if read routes scan report directories and upsert artifacts, opening a historical report mutates `artifacts.updatedAt` and makes a read operation look like report regeneration.
- Rule: artifact read APIs must not run directory ingestion or update artifact rows.

### 2. Signatures

- Read list: `GET /api/artifacts -> ArtifactDto[]`
- Read detail: `GET /api/artifacts/:id -> { artifact: ArtifactDto; files: ArtifactFileDto[]; evidence: EvidenceLinkDto[] }`
- Read file: `GET /api/artifacts/file/* -> file bytes`
- Explicit refresh: `POST /api/artifacts/refresh -> { artifacts: ArtifactDto[] }`
- Index ingestion: `ingestReports(roots?: ReportRoot[]): ArtifactDto[]`

### 3. Contracts

- `GET /api/artifacts` returns `listArtifacts()` from SQLite only.
- `GET /api/artifacts/:id` returns `getArtifact()`, `listArtifactFiles()`, and `listEvidenceLinks()` from SQLite only.
- `GET /api/artifacts/file/*` reads the requested report file from disk after `safePublicPath()` validation only.
- `POST /api/artifacts/refresh` is the user- or workflow-triggered boundary that may call `ingestReports()` and upsert artifact rows.
- Workflow completion code that needs newly generated reports must explicitly ingest/bind artifacts; it must not rely on read routes to discover new files.

### 4. Validation & Error Matrix

- Unknown artifact id on detail route -> `404 { error: "Artifact not found" }`.
- Unsafe or missing file path -> `404 { error: "File not found" }`.
- Report directory exists on disk but has not been ingested -> read list/detail do not discover it; explicit refresh or workflow binding must ingest it.

### 5. Good/Base/Bad Cases

- Good: opening report workspace calls `GET /api/artifacts`, returns current DB index, and does not change `artifacts.updatedAt`.
- Good: clicking the UI "刷新" control calls `POST /api/artifacts/refresh`, scans report roots, and updates the artifact index.
- Base: no artifacts are indexed; `GET /api/artifacts` returns `[]`.
- Bad: `GET /api/artifacts` calls `ingestReports()`.
- Bad: `GET /api/artifacts/:id` calls `ingestReports()` before reading detail.

### 6. Tests Required

- Route test: with a report folder on disk but no indexed artifacts, `GET /api/artifacts` returns `[]`.
- Route test: `POST /api/artifacts/refresh` ingests the folder and returns the artifact.
- Route test: after refresh, `GET /api/artifacts/:id` returns detail without changing the artifact `updatedAt`.
- Frontend DOM test: report workspace refresh button uses `POST /api/artifacts/refresh`, while initial load uses read-only list.

### 7. Wrong vs Correct

#### Wrong

```ts
artifactsRouter.get("/", (_req, res) => {
  ingestReports();
  res.json(listArtifacts());
});
```

#### Correct

```ts
artifactsRouter.get("/", (_req, res) => {
  res.json(listArtifacts());
});

artifactsRouter.post("/refresh", (_req, res) => {
  res.json({ artifacts: ingestReports() });
});
```

## Migrations

(To be filled by the team)

---

## Naming Conventions

<!-- Table names, column names, index names -->

(To be filled by the team)

---

## Common Mistakes

<!-- Database-related mistakes your team has made -->

(To be filled by the team)
