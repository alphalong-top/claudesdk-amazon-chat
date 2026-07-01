# State Management

> How state is managed in this project.

---

## Overview

The frontend uses React component state and AI SDK chat state. Backend SQLite remains the durable source of truth for conversations, messages, runs, and artifacts.

Frontend state may improve responsiveness, but it must not be the only copy of chat transcripts or report bindings.

---

## State Categories

<!-- Local state, global state, server state, URL state -->

(To be filled by the team)

---

## When to Use Global State

<!-- Criteria for promoting state to global -->

(To be filled by the team)

---

## Server State

- Conversation list state comes from `/api/conversations`.
- Conversation detail state comes from `/api/conversations/:id`.
- Artifact state comes from `/api/artifacts`.
- When `/api/chat` returns `x-conversation-id`, activate that id and refresh the conversation list immediately. Do not wait for stream completion to show a new accepted conversation in the sidebar.
- On conversation switch or new draft creation, clear run-local UI state such as tool events and run status.

## Scenario: Current Report Selection

### 1. Scope / Trigger

- Trigger: the report rail derives a "current conversation report" from chat messages, artifacts, active conversation id, and active run id.
- Risk: title-token similarity can accidentally promote a previous conversation's report as "打开本次会话最新报告" after a new unrelated conversation starts.

### 2. Signatures

- Selector:
  - `selectCurrentReport(messages: WorkbenchMessage[], artifacts: ArtifactSummary[], context?: { conversationId?: string | null; runId?: string | null }): CurrentReportSelection`
- Selection result:
  - `{ artifact: ArtifactSummary | null; artifacts: ArtifactSummary[]; matched: boolean; reason: "conversation" | "latest" | "empty" }`

### 3. Contracts

- `matched=true` is allowed only when there is explicit evidence:
  - artifact `runId` equals active `runId`;
  - artifact `conversationId` equals active `conversationId`;
  - current assistant/user text explicitly mentions an artifact path that matches the artifact.
- Title tokens, keyword overlap, report kind labels, and latest timestamps may rank fallback display, but they must not set `matched=true`.
- When `matched=false`, the report rail may list recent reports but must label them as non-current fallback/recent items.
- A new blank draft has no active conversation/run evidence, so old artifacts must not be shown with the current-session CTA.

### 4. Validation & Error Matrix

- No artifacts -> `{ artifact: null, artifacts: [], matched: false, reason: "empty" }`.
- Active `runId` and matching artifact -> current selection, `matched=true`.
- Active `conversationId` and matching artifacts -> all matching artifacts returned, `matched=true`.
- Only title/keyword similarity -> newest/best fallback artifact may be returned, but `artifacts=[]`, `matched=false`, `reason="latest"`.
- Explicit path mention -> matching artifact returned with `matched=true`.

### 5. Good/Base/Bad Cases

- Good: completed run binds artifacts by `conversationId/runId`; report rail shows "打开本次会话最新报告".
- Base: no bound artifact yet; report rail shows generation/pending state and recent non-current reports.
- Bad: `/product-research "helium tank for balloons" US` in a new conversation marks an older `helium_tank_for_balloons...` artifact as current based only on shared tokens.
- Bad: stale `runStatus.runId` survives after switching conversations and selects the previous run's artifact.

### 6. Tests Required

- Selector test: title-token overlap does not mark a previous artifact as current.
- Selector test: active `runId` and active `conversationId` still select bound artifacts.
- DOM test: report rail labels recent fallback reports as non-current.
- DOM/state test: new draft or conversation switch clears run-local state before selecting current reports.

### 7. Wrong vs Correct

#### Wrong

```ts
const matched = score >= 120 || pathHints.some((path) => artifactMatchesPath(artifact, path));
```

#### Correct

```ts
const matched = pathHints.some((path) => artifactMatchesPath(artifact, path));
```

Conversation and run id checks happen before this fallback loop. Similarity scoring can still choose a fallback artifact to display, but cannot make it current.

---

## Common Mistakes

<!-- State management mistakes your team has made -->

(To be filled by the team)
