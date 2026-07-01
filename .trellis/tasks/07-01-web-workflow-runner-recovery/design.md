# Web workflow runner and recovery design

## Scope

Implement the first direct backend runner for `/keyword-research {ASIN} {site}` and restore running workflow state after refresh. Keep the existing Codex chat agent for non-command consultation, but run that browser-facing agent inside an isolated AmazonChat business workspace rather than the local development repository.

## Architecture

### Current flow

```text
Browser /api/chat
-> chat-route
-> CodexAgentSession
-> codex exec reads repository root, Trellis, git state, scripts, generated files
-> chat-route persists assistant chunks and run status
```

This is too slow for explicit browser workflow commands because Codex spends time operating like a local development agent.
It is also unsafe for natural-language browser turns because Web Codex can see local development task systems and may start doing Trellis/git/npm work.

### Target first flow

```text
Browser /api/chat
-> chat-route
-> command router detects /keyword-research
-> backend workflow runner creates/uses run
-> child process executes existing keyword workflow script
-> script performs Sorftime collection and existing LLM classification/report generation
-> runner persists progress, terminal status, artifacts
-> frontend restores/polls conversation run state
```

### Target fallback agent flow

```text
Browser /api/chat
-> chat-route
-> CodexAgentSession
-> ensureWebAgentWorkspace()
   - rebuilds .tmp/web-agent-workspace from repo-owned business assets
   - writes Web-only AGENTS.md
   - copies only AmazonChat business skills
   - creates report/upload directory entry points
-> codex exec --cd .tmp/web-agent-workspace with controlled env
-> chat-route persists assistant chunks, tool events, run status
```

The Web workspace is a generated runtime cache, not a second source of truth:

- Source of truth for business skills remains `.agents/skills/{amazon-analyse,review-analysis,keyword-research,category-selection,product-research}`.
- Source of truth for browser credentials remains encrypted SQLite settings, injected as `CODEX_API_KEY`/`OPENAI_API_KEY` and `SORFTIME_MCP_KEY`.
- The generated workspace must not contain `.trellis`, `.git`, package source, local development `AGENTS.md`, `.mcp.json`, or `.codex/config.toml`.
- The generated workspace may be deleted and rebuilt at any time.

## Backend contracts

### Conversation detail

Extend the conversation detail response to include optional runtime state:

```ts
{
  ...conversation,
  messages,
  latestRun?: RunDto | null,
  toolEvents?: ToolEventData[]
}
```

This avoids adding separate frontend calls for the first recovery pass. The repository already has run and tool event tables.

### Run repository

Add queries:

- `listRunsForConversation(conversationId)`
- `getLatestRunForConversation(conversationId)`
- `finishRunIfRunning(runId, input)`

Use latest `startedAt` ordering. For the frontend, expose the latest run even if terminal, because it helps report matching and failure display.
Terminal run status is write-once from the perspective of late background completion: if a cancel request already marked a run `cancelled`, later agent result/error/finally handlers must not overwrite it.

### Keyword workflow runner

Create a server-side runner module responsible for:

- Validating parsed command input from existing command validation/parser logic.
- Creating assistant progress text that is user-facing, not local-dev chatter.
- Creating durable tool events for the script execution.
- Running:

```bash
python .agents/skills/keyword-research/scripts/workflow.py <ASIN> <SITE> --no-claude-code-env
```

- Capturing stdout/stderr safely with secret redaction.
- Detecting generated artifact directory from stdout or by scanning `keyword-reports/` before/after.
- Binding new artifacts to the current run with existing `bindRunArtifacts`.
- Finishing the run as `completed` or `failed`.

The script remains the owner of Sorftime data collection and keyword AI/LLM classification/report generation. The runner is not a replacement analysis engine.

### `/api/chat` integration

In `chat-route.ts`, after command validation and conversation/run creation logic, route recognized `/keyword-research` to the direct runner. Other inputs continue to `AgentSession`.

The response can still use AI SDK UI message stream so the browser receives progress and run-status events. The runner should write start/progress/tool/status events through the same writer shape used by the Codex path.

## Frontend contracts

### Conversation restoration

`AppShell.loadConversation()` and initial restore must:

- Set `chat.messages` from persisted messages.
- Set `runStatus` from `detail.latestRun`.
- Set `toolEvents` from `detail.toolEvents`.
- If latest run is running, start polling that conversation.

### Polling

For the first implementation, use interval polling of `getConversation(id)` while the latest run is `running`.

Polling updates:

- messages
- runStatus
- toolEvents
- reports when terminal or artifacts appear

Stop polling when no active conversation exists or latest run is terminal.

## Tradeoffs

- Polling is simpler than SSE reconnect and enough for recovery. It can be replaced later by a run event stream.
- First scope is keyword workflow only. Other commands can use the same runner interface later.
- Direct workflow command execution improves speed but still depends on the keyword script duration and its embedded LLM classification behavior.
- Copying business skills into the Web workspace avoids symlink leakage into the repository root. Rebuilding the cache keeps maintenance centralized in the repo-owned skill directories.
- Report-output behavior for unsupported agent-driven workflows remains less deterministic than direct runners. The long-term fix is to add direct runners for each slash workflow; the isolation work prevents the fallback agent from becoming a local development agent in the meantime.

## Rollback

If the direct runner fails unexpectedly, revert the `/keyword-research` routing branch and keep the Codex path. Database additions are read-only query helpers and do not require migrations.
If workspace isolation breaks fallback consultation, point `CodexAgentSession` back to the prior working directory only as an emergency rollback, then block Web agent execution until a safe workspace can be restored.
