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
