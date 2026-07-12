# Component Guidelines

> How components are built in this project.

---

## Overview

<!--
Document your project's component conventions here.

Questions to answer:
- What component patterns do you use?
- How are props defined?
- How do you handle composition?
- What accessibility standards apply?
-->

(To be filled by the team)

---

## Component Structure

<!-- Standard structure of a component file -->

(To be filled by the team)

---

## Props Conventions

<!-- How props should be defined and typed -->

(To be filled by the team)

---

## Styling Patterns

<!-- How styles are applied (CSS modules, styled-components, Tailwind, etc.) -->

(To be filled by the team)

---

## Accessibility

<!-- A11y requirements and patterns -->

(To be filled by the team)

---

## Scenario: Inline Agent Activity Feedback

### 1. Scope / Trigger

- Trigger: chat runs can spend a long time collecting data, running scripts, or calling Sorftime before producing readable assistant text.
- Risk: if progress is shown only in a side timeline or as a blinking cursor, users cannot tell whether the agent is working, stalled, or waiting for output.
- Rule: the primary running state must be visible inside the current assistant message area.

### 2. Signatures

- Chat component props:
  - `runStatus?: RunStatusData | null`
  - `toolEvents?: ToolEventData[]`
- Event formatter:
  - `formatToolEventSummary(event: ToolEventLike): string`
  - `toolEventTone(status: ToolEventStatus): "active" | "muted" | "danger"`

### 3. Contracts

- `ChatWorkspace` receives tool events from `AppShell` and displays recent activity in the assistant bubble while a run is busy.
- If no assistant text has streamed yet, the pending assistant message must still show an activity panel, not only a cursor or dots.
- If assistant text is streaming, the activity panel may appear below the streamed markdown so the current backend action remains visible.
- The right rail may keep reports and artifacts; it must not be the only place users can see live progress.
- Activity UI must tolerate empty events and show a useful startup/waiting state.

### 4. Validation & Error Matrix

- `status="streaming"` with no assistant message -> pending assistant bubble displays activity.
- Running tool event -> activity title displays `formatToolEventSummary(event)`.
- No tool events yet -> activity panel displays a startup/waiting message.
- Failed run -> failure detail remains in the chat error area.

### 5. Good/Base/Bad Cases

- Good: user sees "执行关键词调研工作流" directly under the active assistant response.
- Base: user sees "正在启动智能体" while waiting for the first event.
- Bad: only the right-side timeline shows tool progress.
- Bad: the main chat area shows only a blinking caret for a long-running backend job.

### 6. Tests Required

- DOM test: pending assistant state renders `.agent-activity-panel`.
- DOM test: running conversation restored from backend shows tool event summary in chat.
- App shell test: right-side `.tool-timeline` is not required for live progress.

### 7. Wrong vs Correct

#### Wrong

```tsx
{streaming ? <span className="stream-cursor" /> : null}
```

#### Correct

```tsx
{streaming ? (
  <AgentActivityPanel runStatus={runStatus} events={toolEvents} />
) : null}
```

---

## Scenario: Assistant-UI Chat Surface

### 1. Scope / Trigger

- Trigger: the main chat surface needs mature chat-thread behavior and should reuse the installed open-source assistant-ui packages where they fit.
- Risk: a drop-in assistant-ui thread can bypass this app's custom persistence, run recovery, workflow command cards, run cancellation, report binding, and tool-event status display.
- Rule: use assistant-ui as a runtime/thread primitive foundation, not as a black-box replacement for the AmazonChat workflow state.

### 2. Signatures

- App shell runtime:
  - `useAISDKRuntime(chat, { joinStrategy: "none" })`
  - `<AssistantRuntimeProvider runtime={assistantRuntime}>`
- Chat workspace runtime flag:
  - `assistantUiRuntime?: boolean`
- Thread wrapper:
  - `ThreadPrimitive.Root`
  - `ThreadPrimitive.Viewport`
  - `ThreadPrimitive.ScrollToBottom`

### 3. Contracts

- `AppShell` owns the AI SDK `useChat` transport, conversation restore, run polling, report refresh, stop, and retry behavior.
- `ChatWorkspace` may render assistant-ui thread primitives only when it is under `AssistantRuntimeProvider`.
- Standalone component tests may render `ChatWorkspace` without assistant-ui runtime and should use the plain fallback wrapper.
- Empty welcome state must not auto-scroll to the bottom; enable thread auto-scroll only when actual messages exist.
- The custom workflow command menu and inline `AgentActivityPanel` remain project-owned UI.

### 4. Validation & Error Matrix

- AppShell DOM test: `[data-assistant-ui="thread"]` is present in the live app path.
- ChatWorkspace DOM test: rebuilt message anatomy renders `.message-avatar`, `.message-stack`, and icon send/stop controls.
- Empty state browser check: assistant-ui viewport starts at `scrollTop=0` so the welcome heading is visible.
- Test helper: JSDOM cleanup closes the window and unreferences assistant-ui/React scheduler `MessagePort` handles.

### 5. Wrong vs Correct

#### Wrong

```tsx
<Thread />
```

This loses AmazonChat-specific workflow cards, run status, report binding, and custom retry/stop controls unless fully reimplemented.

#### Correct

```tsx
<AssistantRuntimeProvider runtime={assistantRuntime}>
  <ChatWorkspace assistantUiRuntime {...projectOwnedRuntimeProps} />
</AssistantRuntimeProvider>
```

---

## Common Mistakes

<!-- Component-related mistakes your team has made -->

(To be filled by the team)
