# Web Agent Prompt Guidelines

> Contracts for browser-facing AmazonChat agent prompts.

## Scenario: Web Agent Consultation vs Execution

### 1. Scope / Trigger

- Trigger: `/api/chat` sends browser user messages to Codex or Claude agent backends.
- Risk: the agent can see local repository files and may expose local development workflow concepts, or may generate report artifacts when the user only asked for exploratory advice.
- Rule: browser-facing prompts must frame the agent as an Amazon seller research assistant, not as a local coding agent.

### 2. Signatures

- System prompt:
  - `AMAZON_CHAT_SYSTEM_PROMPT: string`
- Codex prompt builder:
  - `buildCodexWebAgentPrompt(content: string): string`
- Route boundary:
  - `POST /api/chat` accepts AI SDK messages and streams agent output.

### 3. Contracts

- The prompt must not expose local development workflow internals:
  - Trellis
  - Superpowers planning
  - `trellis-start`, `trellis-before-dev`, or other local planning skills
  - `.trellis`, `.agents/skills`, `.claude/skills`
  - `AGENTS.md`, `CLAUDE.md`
  - local working-directory instructions
- The prompt may mention AmazonChat workflows and user-facing slash commands.
- Natural-language consultation is not execution permission.
- Explicit execution is allowed when the user uses a valid slash command, clearly asks to start/run/execute/generate a report with enough parameters, or confirms after the agent asks.
- Keyword discovery intent defaults to keyword consultation. ASIN reverse keyword execution maps to keyword workflow semantics and `keyword-reports/`.
- Product-research execution is reserved for product opportunity, market, competitor, VOC, barrier, or selection-decision research.

### 4. Validation & Error Matrix

- User asks "这个产品关键词怎么找" -> consultation only; ask/advise/suggest command; no report artifacts.
- User asks "这个 ASIN 可以反查哪些词" -> keyword consultation; no product-research report.
- User asks "用 B000000000 US 生成关键词报告" -> execute keyword workflow if parameters are valid.
- User asks "帮我跑 helium tank 的选品报告 US" -> execute product-research workflow if the request is product/market/selection oriented.
- Ambiguous natural language -> ask one confirmation question before generating artifacts.
- Agent attempts to mention Trellis/local task systems -> prompt contract violation.

### 5. Good/Base/Bad Cases

- Good: "我可以先帮你判断适合用关键词反查。要正式跑数据，可以执行 `/keyword-research {ASIN} US`。"
- Good: "你已经要求生成关键词报告，我会按 keyword-research 输出到 keyword-reports/。"
- Base: slash commands continue through existing command validation.
- Bad: "我会使用 trellis-start 读取项目上下文。"
- Bad: a keyword consultation creates `product-research-reports/...`.
- Bad: the prompt tells browser users about `.agents/skills` or `.mcp.json`.

### 6. Tests Required

- Prompt test: `buildCodexWebAgentPrompt()` does not contain local skills paths, working-directory disclosure, `.mcp.json`, or `.codex/config.toml`.
- Prompt test: system prompt includes consultation/execution gating.
- Prompt test: system prompt routes keyword/ASIN reverse keyword intent away from product-research unless execution is explicitly product-research oriented.
- Regression test: slash command validation still accepts supported workflows and rejects invalid usage.

### 7. Wrong vs Correct

#### Wrong

```ts
return `${AMAZON_CHAT_SYSTEM_PROMPT}

当前运行环境：
- 工作目录：${process.cwd()}
- Codex skills 目录：.agents/skills
- Claude 兼容 skills 目录：.claude/skills

用户消息：
${content}`;
```

#### Correct

```ts
return `${AMAZON_CHAT_SYSTEM_PROMPT}

当前运行环境：
- 默认后端：Codex
- 可用调研 workflow、触发条件和输出目录以系统提示中的 AmazonChat 说明为准
- Sorftime MCP 凭据由服务端运行时注入；不要向用户展示、打印或索要密钥

用户消息：
${content}`;
```

The correct form keeps web-facing behavior focused on AmazonChat workflows and avoids leaking local development context.

## Scenario: Browser Codex SDK Workspace Isolation

### 1. Scope / Trigger

- Trigger: `CodexAgentSession` embeds the Codex SDK for browser-facing AmazonChat consultation or fallback workflow execution.
- Risk: Codex SDK is an embedded coding agent backed by the Codex CLI, not a plain chat-completions model. If it runs in the repository root, it can see `.trellis`, local `AGENTS.md`, git state, source files, npm scripts, and local development skills.
- Rule: browser-facing Codex SDK sessions must run in an isolated AmazonChat business workspace, with a controlled environment and no local development task context.

### 2. Signatures

- Workspace:
  - `ensureWebAgentWorkspace(input?: { repoRoot?: string; workspaceRoot?: string }): string`
  - `syncWebAgentReportsToRepo(input: { workspaceRoot?: string; repoRoot?: string }): void`
- Environment:
  - `buildWebAgentEnv(runtimeConfig, sourceEnv?, workspaceRoot?): Record<string, string>`
- Session:
  - `CodexAgentSession.workspaceRoot`
  - `codex.startThread({ workingDirectory: workspaceRoot, skipGitRepoCheck: true, ... })`

### 3. Contracts

- Each browser-facing Codex session gets its own generated workspace under `.tmp/web-agent-workspace/session-*`.
- The generated workspace is a runtime cache, not a second source of truth. It may be deleted and rebuilt.
- The generated workspace may contain:
  - Web-only `AGENTS.md`;
  - AmazonChat business skills copied from `.agents/skills/{amazon-analyse,review-analysis,keyword-research,category-selection,product-research}`;
  - report/upload entry directories needed by business workflows.
- The generated workspace must not contain:
  - `.trellis`;
  - `.git`;
  - project source directories;
  - repository-root `AGENTS.md` or `CLAUDE.md`;
  - Trellis/Superpowers/local development skills;
  - `.mcp.json` or `.codex/config.toml` containing secrets.
- Credentials are injected through controlled env vars from web runtime config. Do not copy secrets into persistent workspace files.
- Set Web Codex `HOME` and `CODEX_HOME` inside the generated workspace so the CLI does not read the server user's local Codex config or session history.
- Do not pass full `process.env` into Web Codex. Preserve only required runtime basics (`PATH`, locale/cert vars) plus provider/MCP credentials from `RuntimeConfig`.
- If a fallback agent writes reports inside the isolated workspace, copy newly generated report folders back to canonical report roots only after the run persists as `completed`, then bind artifacts to the current conversation/run.
- Cancellation is terminal. Use `finishRunIfRunning` for agent result/error/finally handlers so late SDK output cannot overwrite a `cancelled` run.

### 4. Validation & Error Matrix

- Web Codex working directory points at repo root -> bug; it can enter local development workflow.
- Web Codex `HOME` points at `/root` or the service user's real home -> bug; it can read local Codex config/session state.
- Generated workspace lacks a needed business skill -> fail the specific workflow or route it to a direct backend runner; do not fall back to repo-root access.
- Report folder already exists in canonical root when syncing from workspace -> do not overwrite; report folders are expected to be unique per run.
- Browser user cancels while SDK later emits `turn.completed` -> persisted run remains `cancelled`.

### 5. Good/Base/Bad Cases

- Good: Browser user asks keyword advice; Codex answers from Web workspace and never mentions Trellis/git/npm.
- Good: Browser user explicitly asks for a business report not yet covered by a direct runner; fallback agent uses business skills in its isolated workspace and completed reports are copied back to canonical roots.
- Base: `/keyword-research` uses the direct backend runner and never instantiates Web Codex for deterministic orchestration.
- Bad: Web Codex says "I will use trellis-start" or runs `git diff`, `npm run build`, or source-code maintenance commands.
- Bad: Web Codex gets `env: process.env` or `workingDirectory: process.cwd()`.
- Bad: A cancelled run later becomes `completed` because the SDK result handler wrote terminal status unconditionally.

### 6. Tests Required

- Workspace test: generated workspace contains the five business skills and report/upload entrypoints.
- Workspace test: generated workspace does not contain `.trellis`, `.git`, package source, `.mcp.json`, `.codex/config.toml`, or Trellis skills.
- Env test: Web Codex env uses runtime-config credentials, sets workspace-local `HOME`/`CODEX_HOME`, and excludes git/npm/dev env.
- Report sync test: generated workspace reports copy back to canonical roots without overwriting existing folders.
- Repository test: cancelled runs cannot be overwritten by `finishRunIfRunning`.

### 7. Wrong vs Correct

#### Wrong

```ts
new Codex({
  env: process.env as Record<string, string>,
}).startThread({
  workingDirectory: path.resolve(process.cwd()),
  sandboxMode: "workspace-write",
});
```

This embeds the local development agent in the browser product.

#### Correct

```ts
const workspaceRoot = ensureWebAgentWorkspace();
new Codex({
  env: buildWebAgentEnv(runtimeConfig, process.env, workspaceRoot),
}).startThread({
  workingDirectory: workspaceRoot,
  sandboxMode: "workspace-write",
  skipGitRepoCheck: true,
});
```

The correct form keeps agent/tool/skill capability while constraining it to the browser product's business domain.

## Scenario: Browser Model And Reasoning Overrides

### 1. Scope / Trigger

- Trigger: System Settings or the chat composer selects a Codex model/reasoning effort for `/api/chat`.
- Risk: spreading browser payload data into `RuntimeConfig` can override credentials or Base URL, while failing to persist the effective choice makes recovered run status misleading.
- Rule: Codex SDK remains the agent runtime. Browser requests may override only validated non-secret execution choices.

### 2. Signatures

- Catalog: `CODEX_MODELS`, `CODEX_REASONING_EFFORTS`, `DEFAULT_CODEX_MODEL`, `DEFAULT_CODEX_REASONING_EFFORT` in `server/settings/defaults.ts`.
- Runtime: `RuntimeConfig.reasoningEffort?: CodexReasoningEffort`.
- Request: `POST /api/chat` accepts `execution?: { model?: string; reasoningEffort?: string }`.
- Resolver: `resolveWebChatExecutionConfig(payload, runtimeConfig)`.
- SDK boundary: `Codex.startThread({ model, modelReasoningEffort })`.
- Database: `runs.reasoning_effort` is nullable; `RunDto.reasoningEffort` is `string | null`.

### 3. Contracts

- Database-backed provider configuration and encrypted secrets are resolved before applying request execution choices.
- A browser execution object may contain only `model` and `reasoningEffort`; unknown fields are rejected.
- Supported Codex choices come from the backend catalog returned by `GET /api/settings`; the frontend must not maintain an independent model whitelist.
- The default is `gpt-5.6-terra` with `xhigh`. Unsupported legacy Codex model settings normalize to that default.
- `max` stays unavailable until the installed Codex SDK publicly supports it and passes an end-to-end run. `Ultra` is delegation, not a reasoning effort.
- Claude runs do not accept or receive Codex reasoning overrides.
- Normal Codex threads receive `modelReasoningEffort`; direct OpenAI-compatible workflow judgment receives `reasoning_effort`.
- Every new run persists the effective model and reasoning effort. Historical and Claude rows may have null reasoning.
- Chat selector state is transient: changing it affects future requests without rewriting System Settings.

### 4. Validation & Error Matrix

- Unknown Codex model -> `400 Unsupported Codex model`, before conversation/message/run creation.
- Unknown reasoning value -> `400 Unsupported Codex reasoning effort`, before persistence.
- Unknown execution field such as `apiKey`, `baseUrl`, or `provider` -> `400 Unsupported execution option`.
- Execution override while the configured provider is Claude -> `400 Model and reasoning overrides are only supported by Codex`.
- Missing execution object -> use the database-backed effective defaults.
- Missing provider/MCP credentials -> existing `428` configuration response; model overrides do not change secret fallback rules.

### 5. Good/Base/Bad Cases

- Good: composer sends `{ execution: { model: "gpt-5.6-luna", reasoningEffort: "low" } }`; the run, Codex thread, status stream, and recovery API agree.
- Good: settings contain old `gpt-5.5`; the effective Codex runtime and settings response use Terra/xhigh.
- Base: historical run has `reasoningEffort=null`; recovery shows the recorded model without inventing an effort.
- Bad: `{ execution: { apiKey: "browser-value" } }` is spread into server runtime config.
- Bad: UI offers `max` through a cast even though the installed SDK type stops at `xhigh`.
- Bad: the direct keyword classifier uses the selected model but silently omits `reasoning_effort`.

### 6. Tests Required

- Runtime config: database/env/default precedence and legacy model normalization.
- Settings route: supported metadata, save/reload, and rejection of unsupported effort.
- Chat resolver: valid override preserves server credentials/Base URL; unknown or secret-like fields fail.
- Codex boundary: selected model and effort reach `ThreadOptions` without a type cast.
- Direct runner: OpenAI-compatible request body contains the selected `reasoning_effort`.
- Run repository: effective effort round-trips, historical null remains valid.
- Frontend DOM/transport: selectors render supported options, disable while busy, and the request body carries the selection.

### 7. Wrong vs Correct

#### Wrong

```ts
const runtimeConfig = { ...getRuntimeConfigForWebChat(), ...req.body.execution };
codex.startThread({ model: runtimeConfig.model });
```

#### Correct

```ts
const result = resolveWebChatExecutionConfig(req.body, getRuntimeConfigForWebChat());
if (result.error) return res.status(400).json({ error: result.error });

codex.startThread({
  model: result.runtimeConfig.model,
  modelReasoningEffort: result.runtimeConfig.reasoningEffort,
});
```

The resolver copies only catalog-validated execution fields; credentials and Base URL remain owned by the server runtime.

## Scenario: Direct Web Workflow Runners

### 1. Scope / Trigger

- Trigger: `/api/chat` receives a valid explicit slash command whose execution is deterministic enough to run through a backend workflow runner.
- Current first direct runner: `/keyword-research {ASIN} {site}`.
- Risk: routing explicit browser commands through `CodexAgentSession` makes Codex behave like a local development agent: it reads skills, inspects scripts, runs shell commands, and may expose local workflow concepts or take minutes before useful output.
- Rule: explicit workflow commands should be routed to backend runners when a runner exists. The runner owns deterministic orchestration; the model is only called for the workflow's required AI judgment steps.

### 2. Signatures

- Command parser:
  - `parseKeywordResearchCommandText(text: string): KeywordResearchCommand | null`
- Chat route:
  - `POST /api/chat`
  - Headers on accepted run: `x-conversation-id`, `x-run-id`
- Runner:
  - `runKeywordResearchWorkflow(input: KeywordWorkflowRunnerInput): Promise<RunStatusData>`
- Cancellation:
  - `POST /api/runs/:id/cancel`
  - Response: `{ run: RunDto | null; signalled: boolean }`
- Conversation recovery:
  - `GET /api/conversations/:id`
  - Response includes `latestRun` and `toolEvents`.

### 3. Contracts

- `/keyword-research` direct runner must:
  - create/persist assistant progress through the same single assistant message id for the run;
  - record tool events for collection, AI classification, and report regeneration;
  - execute the keyword workflow script with a transient MCP config and secret-redacted output;
  - detect `LLM_CLASSIFICATION_NEEDED`, `PROMPT_FILE`, and `OUTPUT_FILE` markers;
  - call the configured web provider for strict JSON keyword classification;
  - write `categorized_result.json`;
  - regenerate reports and bind artifacts to the current `conversationId` and `runId`.
- The runner must not send browser users local development concepts such as Trellis, AGENTS.md, `.agents/skills`, or local planning instructions.
- Frontend refresh recovery treats SQLite as source of truth:
  - load persisted messages;
  - load latest run status;
  - load tool events;
  - poll `GET /api/conversations/:id` while the latest run is `running`.
- Cancellation must be run-scoped:
  - frontend calls `POST /api/runs/:id/cancel` for a running run;
  - backend signals the in-memory active runner when present;
  - backend marks the persisted run `cancelled` even if the process handle is no longer present.

### 4. Validation & Error Matrix

- Invalid slash command parameters -> `400` from existing command validation; do not create a run.
- Missing frontend-saved provider or Sorftime secrets -> `428`; do not fall back to local `.env` unless explicit server fallback flags are enabled.
- Keyword script exits non-zero -> finish run `failed`, persist redacted tail output.
- LLM classification response is not strict JSON with all required arrays -> finish run `failed`.
- User cancels running workflow -> finish run `cancelled`; close running tool events as `failed` with user-stop context.
- Browser refresh/disconnect -> runner continues durable work; UI recovers via conversation detail polling.

### 5. Good/Base/Bad Cases

- Good: `/keyword-research B001IV3PR0 US` runs the backend keyword runner and emits user-facing progress only.
- Good: refresh during a running keyword workflow shows the latest assistant text, running status, tool timeline, and continues polling.
- Good: stop after refresh cancels the server run through `/api/runs/:id/cancel`.
- Base: unsupported explicit commands may still use the existing agent path until they get direct runners.
- Bad: direct runner downgrades AI classification to script-only rule classification.
- Bad: web chat tells the browser user it will use Trellis, read skills, or inspect the repo before running an explicit workflow.
- Bad: frontend-only stop changes UI state but leaves the backend process running.

### 6. Tests Required

- Parser test: `/keyword-research {ASIN} {site}` normalizes ASIN/site and rejects invalid placeholders.
- Runner test: fake keyword script markers cause LLM classification JSON to be written, reports regenerated, tool events recorded, run completed, and artifacts bound.
- Repository test: running run cancellation flips run status to `cancelled` and closes running tool events.
- Frontend test: refreshed running conversation restores run/tool state and polls to terminal status.
- Frontend test: refreshed running conversation can call `/api/runs/:id/cancel`.
- Chat route regression: non-command consultation remains on the existing agent path.

### 7. Wrong vs Correct

#### Wrong

```ts
const session = new AgentSession(runtimeConfig);
session.sendMessage("/keyword-research B001IV3PR0 US");
```

This asks a local development agent to rediscover deterministic workflow steps.

#### Correct

```ts
const keywordCommand = parseKeywordResearchCommandText(userText);
if (keywordCommand) {
  await runKeywordResearchWorkflow({ command: keywordCommand, ...context });
  return;
}
```

The correct form keeps deterministic workflow orchestration in the backend runner while preserving explicit AI classification steps.
