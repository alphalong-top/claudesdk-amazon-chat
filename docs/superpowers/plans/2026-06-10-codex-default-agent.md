# Codex Default Agent Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make AmazonChat default to Codex while keeping Claude Agent SDK as an explicit compatibility backend.

**Architecture:** Introduce a provider-neutral agent interface consumed by the Express/WebSocket server. Move Claude-specific code into one adapter, add a Codex adapter, and make `AGENT_PROVIDER=codex` the default. Add Codex-compatible skills and configuration while preserving `.mcp.json` compatibility for existing scripts.

**Tech Stack:** TypeScript, Express, WebSocket, React, Vite, Claude Agent SDK, Codex SDK, Python skill scripts, Codex `.agents/skills`, `.codex/config.toml`, `.mcp.json`.

---

## File Structure

- Create `server/agents/types.ts`: normalized agent provider interfaces and message types.
- Create `server/agents/system-prompt.ts`: shared AmazonChat system prompt text.
- Create `server/agents/provider.ts`: selects `codex` by default or `claude` explicitly.
- Create `server/agents/claude-agent.ts`: current Claude SDK implementation moved out of `server/agent-client.ts`.
- Create `server/agents/codex-agent.ts`: Codex SDK implementation.
- Modify `server/agent-client.ts`: thin facade that exports the selected provider session for current imports.
- Modify `server/index.ts`: consume normalized messages and provider-aware health info.
- Modify `package.json` and `package-lock.json`: add `@openai/codex-sdk`.
- Create `.agents/skills/*`: Codex-compatible copies of the existing Amazon skills.
- Modify relevant skill scripts in `.agents/skills/**/scripts/*.py`: project root detection supports `.agents`.
- Modify `.gitignore`: ignore `.codex/config.toml` but allow `.codex/config.example.toml`.
- Create `.codex/config.example.toml`: Sorftime MCP template.
- Create `AGENTS.md`: Codex project instructions.
- Modify `entrypoint.sh`: generate `.mcp.json` and `.codex/config.toml` from `SORFTIME_MCP_KEY`.
- Modify `Dockerfile`: copy `.agents`, `.codex/config.example.toml`, and `AGENTS.md`.
- Modify `.env.example`: default Codex env plus Claude compatibility env.
- Modify `README.md`: default Codex usage and Claude fallback.
- Add tests under `server/agents/*.test.ts` if the project test runner is introduced; otherwise use focused typecheck/build plus small node smoke scripts.

---

### Task 1: Add Provider-Neutral Types And Shared Prompt

**Files:**
- Create: `server/agents/types.ts`
- Create: `server/agents/system-prompt.ts`
- Modify: `server/agent-client.ts`

- [ ] **Step 1: Create normalized agent types**

Create `server/agents/types.ts`:

```ts
export type AgentProviderName = "codex" | "claude";

export interface AgentMessage {
  type: "assistant" | "tool_use" | "result" | "error" | "session";
  content?: string;
  toolName?: string;
  toolInput?: unknown;
  success?: boolean;
  cost?: number;
  duration?: number;
  error?: string;
  sessionId?: string;
}

export interface AgentSessionLike {
  provider: AgentProviderName;
  providerSessionId: string | null;
  sendMessage(content: string): void;
  getOutputStream(): AsyncGenerator<AgentMessage>;
  close(): void;
}

export interface AgentRuntimeHealth {
  provider: AgentProviderName;
  model: string;
  hasProviderKey: boolean;
  hasSorftimeMcpKey: boolean;
  hasMcpConfig: boolean;
}
```

- [ ] **Step 2: Move the shared prompt into one file**

Create `server/agents/system-prompt.ts`:

```ts
export const AMAZON_CHAT_SYSTEM_PROMPT = `你是 AmazonChat，一个专业的 AI 亚马逊卖家调研助手。

你拥有 5 个专业技能：

一、竞品分析
- amazon-analyse：对竞品Listing进行四维穿透分析（文案逻辑、产品表现、评论洞察、市场动态）。触发：/amazon-analyse {ASIN} {site}

二、品类与选品
- category-selection：基于五维评分模型的品类自动化选品分析。触发：/category-selection {category-or-nodeId} {site} --limit N
- product-research：LLM驱动的两阶段深度选品（数据采集+分析决策）。触发：/product-research {keyword} {site}

三、关键词与评论
- keyword-research：2000+关键词深度采集与8维度LLM智能分类。触发：/keyword-research {ASIN} {site}
- review-analysis：差评痛点分类、6维分析、改进建议和客服模板。触发：/review-analysis {ASIN} {site}

工作原则：
1. 所有数据通过 Sorftime MCP 获取（可用 MCP 或 curl 调用）
2. Sorftime key 可从 .mcp.json 或 Codex MCP 配置读取
3. 使用 Python 脚本处理数据和生成报告
4. 报告输出到 reports/ 或 review-analysis-reports/ 目录
5. 用中文回复用户
6. 支持的亚马逊站点：US, GB, DE, FR, IN, CA, JP, ES, IT, MX, AE, AU, BR, SA

文件输出：
- 竞品分析 → reports/analysis_{ASIN}_{site}_{date}.md
- 品类选品 → reports/{category}_analysis_{date}/ (md + html + xlsx)
- 关键词   → reports/keyword_analysis_{ASIN}_{date}/ (md + csv + html)
- 选品决策 → reports/product_research_{keyword}_{date}/ (json + html)
- 评论分析 → review-analysis-reports/{ASIN}_{site}_{date}/ (md + json)

用户上传的文件在 uploads/ 目录下。`;
```

- [ ] **Step 3: Keep `server/agent-client.ts` compiling temporarily**

Do not change behavior yet. Only import no new code into callers until Task 2.

- [ ] **Step 4: Verify typecheck**

Run:

```bash
npm run typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/agents/types.ts server/agents/system-prompt.ts
git commit -m "feat: add provider-neutral agent types"
```

---

### Task 2: Move Existing Claude SDK Logic Into A Claude Adapter

**Files:**
- Create: `server/agents/claude-agent.ts`
- Modify: `server/agent-client.ts`
- Modify: `server/agents/types.ts`

- [ ] **Step 1: Create the Claude adapter**

Create `server/agents/claude-agent.ts` by moving current `AgentSession` logic from `server/agent-client.ts`. Use this shape:

```ts
import { query } from "@anthropic-ai/claude-agent-sdk";
import path from "path";
import dotenv from "dotenv";
import { MessageQueue } from "../message-queue.js";
import { fileLog } from "../logger.js";
import { AMAZON_CHAT_SYSTEM_PROMPT } from "./system-prompt.js";
import type { AgentMessage, AgentSessionLike } from "./types.js";

dotenv.config({ override: true });

interface ClaudeSDKMessage {
  type: string;
  subtype?: string;
  session_id?: string;
  message?: {
    role: string;
    content: any;
  };
  result?: string;
  total_cost_usd?: number;
  duration_ms?: number;
}

export class ClaudeAgentSession implements AgentSessionLike {
  provider = "claude" as const;
  providerSessionId: string | null = null;
  private queue = new MessageQueue();
  private outputIterator: AsyncIterator<ClaudeSDKMessage> | null = null;
  private started = false;

  private ensureStarted() {
    if (this.started) return;
    this.started = true;

    fileLog("Agent", "Starting Claude SDK | MODEL:", process.env.MODEL || "sonnet", "| BASE_URL:", process.env.ANTHROPIC_BASE_URL || "(default)");

    try {
      const stream = query({
        prompt: this.queue as any,
        options: {
          cwd: path.resolve(process.cwd()),
          settingSources: ["project"],
          allowedTools: ["Skill", "Task", "Bash", "Read", "Write", "Glob", "Grep", "WebSearch", "TodoWrite"],
          systemPrompt: AMAZON_CHAT_SYSTEM_PROMPT,
          maxTurns: 80,
          model: process.env.MODEL || "sonnet",
          permissionMode: "bypassPermissions",
          stderr: (data: string) => {
            fileLog("SDK.stderr", data.replace(/\n$/, ""));
          },
          env: {
            ...process.env,
            ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY,
            ANTHROPIC_BASE_URL: process.env.ANTHROPIC_BASE_URL,
          },
        },
      });

      this.outputIterator = stream[Symbol.asyncIterator]();
    } catch (e) {
      fileLog("Agent", "FAILED to start Claude SDK:", e);
      this.started = false;
    }
  }

  sendMessage(content: string) {
    fileLog("UserMsg", content);
    this.ensureStarted();
    this.queue.push(content);
  }

  async *getOutputStream(): AsyncGenerator<AgentMessage> {
    while (!this.outputIterator) {
      await new Promise((r) => setTimeout(r, 50));
    }

    while (true) {
      try {
        const { value, done } = await this.outputIterator.next();
        if (done) break;
        const normalized = this.normalizeMessage(value);
        if (normalized) yield normalized;
      } catch (e) {
        fileLog("Agent", "Claude stream error:", e);
        yield { type: "error", error: e instanceof Error ? e.message : String(e) };
        break;
      }
    }
  }

  private normalizeMessage(msg: ClaudeSDKMessage): AgentMessage | null {
    if (msg.type === "system" && msg.subtype === "init") {
      this.providerSessionId = msg.session_id ?? null;
      fileLog("Agent", "Claude session init:", this.providerSessionId);
      return { type: "session", sessionId: this.providerSessionId ?? undefined };
    }

    if (msg.type === "assistant" && msg.message) {
      for (const block of msg.message.content) {
        if (block.type === "text" && block.text) {
          fileLog("AI", block.text.substring(0, 200));
          return { type: "assistant", content: block.text };
        }
        if (block.type === "tool_use") {
          fileLog("ToolCall", block.name, JSON.stringify(block.input));
          return { type: "tool_use", toolName: block.name, toolInput: block.input };
        }
      }
    }

    if (msg.type === "result") {
      fileLog("Result", msg.subtype || "", "cost:", msg.total_cost_usd, "duration:", msg.duration_ms + "ms");
      return {
        type: "result",
        success: msg.subtype === "success",
        cost: msg.total_cost_usd,
        duration: msg.duration_ms,
      };
    }

    return null;
  }

  close() {
    this.queue.close();
  }
}
```

- [ ] **Step 2: Make `server/agent-client.ts` a compatibility export**

Replace `server/agent-client.ts` contents with:

```ts
export type { AgentMessage } from "./agents/types.js";
export { ClaudeAgentSession as AgentSession } from "./agents/claude-agent.js";
```

- [ ] **Step 3: Update `server/index.ts` import if needed**

If `server/index.ts` still imports `SDKMessage`, update it later in Task 4. At this step, only ensure TypeScript compiles by exporting a compatibility alias if necessary:

```ts
export type { AgentMessage as SDKMessage } from "./agents/types.js";
```

- [ ] **Step 4: Verify Claude-compatible build**

Run:

```bash
npm run typecheck
npm run build
```

Expected: both PASS.

- [ ] **Step 5: Commit**

```bash
git add server/agent-client.ts server/agents/claude-agent.ts server/agents/types.ts
git commit -m "refactor: isolate claude agent backend"
```

---

### Task 3: Add Provider Selection With Codex Default

**Files:**
- Create: `server/agents/provider.ts`
- Modify: `server/agent-client.ts`
- Modify: `server/index.ts`

- [ ] **Step 1: Create provider selection**

Create `server/agents/provider.ts`:

```ts
import fs from "fs";
import path from "path";
import { ClaudeAgentSession } from "./claude-agent.js";
import { CodexAgentSession } from "./codex-agent.js";
import type { AgentProviderName, AgentRuntimeHealth, AgentSessionLike } from "./types.js";

export function getAgentProviderName(): AgentProviderName {
  const raw = (process.env.AGENT_PROVIDER || "codex").toLowerCase();
  if (raw === "claude") return "claude";
  return "codex";
}

export function createAgentSession(): AgentSessionLike {
  const provider = getAgentProviderName();
  if (provider === "claude") return new ClaudeAgentSession();
  return new CodexAgentSession();
}

export function getAgentRuntimeHealth(): AgentRuntimeHealth {
  const provider = getAgentProviderName();
  const mcpPath = path.resolve(process.cwd(), ".mcp.json");

  return {
    provider,
    model: provider === "claude"
      ? process.env.MODEL || "sonnet"
      : process.env.CODEX_MODEL || "gpt-5.4",
    hasProviderKey: provider === "claude"
      ? !!process.env.ANTHROPIC_API_KEY
      : !!process.env.OPENAI_API_KEY,
    hasSorftimeMcpKey: !!process.env.SORFTIME_MCP_KEY,
    hasMcpConfig: fs.existsSync(mcpPath),
  };
}
```

- [ ] **Step 2: Add a temporary Codex stub**

Create `server/agents/codex-agent.ts` so provider selection compiles before the real SDK implementation:

```ts
import { fileLog } from "../logger.js";
import type { AgentMessage, AgentSessionLike } from "./types.js";

export class CodexAgentSession implements AgentSessionLike {
  provider = "codex" as const;
  providerSessionId: string | null = null;
  private pending: string[] = [];
  private closed = false;

  sendMessage(content: string) {
    fileLog("UserMsg", content);
    this.pending.push(content);
  }

  async *getOutputStream(): AsyncGenerator<AgentMessage> {
    while (!this.closed) {
      const next = this.pending.shift();
      if (!next) {
        await new Promise((r) => setTimeout(r, 50));
        continue;
      }
      yield {
        type: "error",
        error: "Codex backend is selected by default but not implemented yet. Complete Task 5 before using it.",
      };
      yield { type: "result", success: false };
    }
  }

  close() {
    this.closed = true;
  }
}
```

- [ ] **Step 3: Update `server/agent-client.ts` facade**

Replace it with:

```ts
export type { AgentMessage as SDKMessage } from "./agents/types.js";
export { createAgentSession as AgentSession } from "./agents/provider.js";
```

If class construction breaks because `new AgentSession()` expects a constructable class, instead export a wrapper:

```ts
import { createAgentSession } from "./agents/provider.js";
import type { AgentMessage, AgentSessionLike } from "./agents/types.js";

export type { AgentMessage as SDKMessage };

export class AgentSession implements AgentSessionLike {
  private inner = createAgentSession();

  get provider() { return this.inner.provider; }
  get providerSessionId() { return this.inner.providerSessionId; }
  sendMessage(content: string) { return this.inner.sendMessage(content); }
  getOutputStream(): AsyncGenerator<AgentMessage> { return this.inner.getOutputStream(); }
  close() { return this.inner.close(); }
}
```

- [ ] **Step 4: Update health endpoint**

In `server/index.ts`, import `getAgentRuntimeHealth`:

```ts
import { getAgentRuntimeHealth } from "./agents/provider.js";
```

Replace `/api/health` env block with:

```ts
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", sessions: sessions.size, env: getAgentRuntimeHealth() });
});
```

- [ ] **Step 5: Verify default provider reports Codex**

Run:

```bash
npm run typecheck
npm run build
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add server/agents/provider.ts server/agents/codex-agent.ts server/agent-client.ts server/index.ts
git commit -m "feat: default agent provider to codex"
```

---

### Task 4: Normalize WebSocket Formatting Around `AgentMessage`

**Files:**
- Modify: `server/index.ts`
- Modify: `server/agents/types.ts`

- [ ] **Step 1: Replace SDK-specific formatting**

In `server/index.ts`, change the import:

```ts
import { AgentSession, SDKMessage } from "./agent-client.js";
```

to:

```ts
import { AgentSession } from "./agent-client.js";
import type { AgentMessage } from "./agents/types.js";
```

Change `formatMessage(message: SDKMessage)` to:

```ts
function formatMessage(message: AgentMessage): OutMessage | null {
  if (message.type === "assistant" && message.content) {
    return { type: "assistant_message", content: message.content };
  }
  if (message.type === "tool_use") {
    return { type: "tool_use", toolName: message.toolName, toolInput: message.toolInput };
  }
  if (message.type === "result") {
    return { type: "result", success: message.success, cost: message.cost, duration: message.duration };
  }
  if (message.type === "error") {
    return { type: "error", error: message.error || "unknown agent error" };
  }
  return null;
}
```

- [ ] **Step 2: Verify Claude adapter still emits expected messages**

Run:

```bash
AGENT_PROVIDER=claude npm run typecheck
AGENT_PROVIDER=claude npm run build
```

Expected: PASS.

- [ ] **Step 3: Commit**

```bash
git add server/index.ts server/agents/types.ts
git commit -m "refactor: normalize agent websocket messages"
```

---

### Task 5: Implement Real Codex Backend

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `server/agents/codex-agent.ts`

- [ ] **Step 1: Install Codex SDK**

Run:

```bash
npm install @openai/codex-sdk
```

Expected: package and lock file updated.

- [ ] **Step 2: Inspect installed SDK types**

Run:

```bash
rg -n "class Codex|startThread|resumeThread|thread.run|AsyncIterable|run\\(" node_modules/@openai/codex-sdk -S
```

Expected: identify exact exported TypeScript API names before editing.

- [ ] **Step 3: Replace Codex stub with SDK implementation**

Use the installed SDK API. The target shape should be:

```ts
import { Codex } from "@openai/codex-sdk";
import { fileLog } from "../logger.js";
import { AMAZON_CHAT_SYSTEM_PROMPT } from "./system-prompt.js";
import type { AgentMessage, AgentSessionLike } from "./types.js";

export class CodexAgentSession implements AgentSessionLike {
  provider = "codex" as const;
  providerSessionId: string | null = null;
  private codex = new Codex();
  private thread = this.codex.startThread();
  private queue: string[] = [];
  private resolvers: Array<() => void> = [];
  private closed = false;

  sendMessage(content: string) {
    fileLog("UserMsg", content);
    this.queue.push(content);
    this.resolvers.shift()?.();
  }

  async *getOutputStream(): AsyncGenerator<AgentMessage> {
    while (!this.closed) {
      const content = await this.nextMessage();
      if (content === null) break;

      const started = Date.now();
      yield { type: "tool_use", toolName: "Codex", toolInput: { provider: "codex", model: process.env.CODEX_MODEL || "gpt-5.4" } };

      try {
        const prompt = `${AMAZON_CHAT_SYSTEM_PROMPT}\n\n用户消息：\n${content}`;
        const result = await this.thread.run(prompt, {
          model: process.env.CODEX_MODEL || "gpt-5.4",
        } as any);

        const finalResponse = String((result as any).finalResponse ?? (result as any).final_response ?? result ?? "");
        if ((this.thread as any).id) this.providerSessionId = String((this.thread as any).id);

        yield { type: "assistant", content: finalResponse };
        yield { type: "result", success: true, duration: Date.now() - started };
      } catch (e) {
        fileLog("Agent", "Codex run error:", e);
        yield { type: "error", error: e instanceof Error ? e.message : String(e) };
        yield { type: "result", success: false, duration: Date.now() - started };
      }
    }
  }

  private async nextMessage(): Promise<string | null> {
    while (!this.closed) {
      const next = this.queue.shift();
      if (next) return next;
      await new Promise<void>((resolve) => this.resolvers.push(resolve));
    }
    return null;
  }

  close() {
    this.closed = true;
    for (const resolve of this.resolvers) resolve();
    this.resolvers = [];
  }
}
```

Adjust `finalResponse`, `model`, and streaming code to match actual installed SDK types discovered in Step 2.

- [ ] **Step 4: Verify Codex build**

Run:

```bash
npm run typecheck
npm run build
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json server/agents/codex-agent.ts
git commit -m "feat: add codex agent backend"
```

---

### Task 6: Add Codex Skills Directory And Fix Skill Paths

**Files:**
- Create: `.agents/skills/**`
- Modify: `.agents/skills/**/SKILL.md`
- Modify: `.agents/skills/**/scripts/*.py`

- [ ] **Step 1: Copy existing skills into Codex location**

Run:

```bash
mkdir -p .agents
cp -a .claude/skills .agents/skills
```

Expected: `.agents/skills/amazon-analyse`, `.agents/skills/category-selection`, `.agents/skills/keyword-research`, `.agents/skills/product-research`, `.agents/skills/review-analysis`.

- [ ] **Step 2: Replace hard-coded `.claude/skills` command examples**

Run:

```bash
rg -n "\\.claude/skills" .agents/skills
```

For each hit in `.agents/skills/**/SKILL.md` and README files, replace `.claude/skills` with `.agents/skills`.

- [ ] **Step 3: Fix project-root detection in copied category workflow**

In `.agents/skills/category-selection/scripts/workflow.py`, replace functions that search only for `.claude` with:

```python
def find_project_root():
    path = os.path.abspath(__file__)
    while path != os.path.dirname(path):
        base = os.path.basename(path)
        if base in ('.claude', '.agents'):
            return os.path.dirname(path)
        if all(os.path.exists(os.path.join(path, marker)) for marker in ('package.json',)):
            return path
        path = os.path.dirname(path)
    return os.getcwd()
```

- [ ] **Step 4: Fix project-root detection in copied keyword workflow**

In `.agents/skills/keyword-research/scripts/workflow.py`, replace `.claude`-only root detection with the same `find_project_root()` body from Task 6 Step 3.

- [ ] **Step 5: Fix product research four-level assumptions if needed**

Run:

```bash
rg -n "dirname\\(dirname\\(dirname\\(dirname|\\.claude|从 scripts/ 向上四级" .agents/skills/product-research/scripts
```

Where scripts derive project root from four fixed parent levels, replace with:

```python
def get_project_root():
    path = os.path.abspath(__file__)
    while path != os.path.dirname(path):
        if os.path.exists(os.path.join(path, 'package.json')):
            return path
        if os.path.basename(path) in ('.claude', '.agents'):
            return os.path.dirname(path)
        path = os.path.dirname(path)
    return os.getcwd()
```

- [ ] **Step 6: Verify no copied Codex skill still references `.claude/skills`**

Run:

```bash
rg -n "\\.claude/skills" .agents/skills
```

Expected: no output, except historical notes if deliberately left in changelogs. If changelogs remain, do not update them unless they affect execution.

- [ ] **Step 7: Run Python help smoke checks**

Run:

```bash
python .agents/skills/category-selection/scripts/workflow.py --help
python .agents/skills/keyword-research/scripts/workflow.py --help
python .agents/skills/product-research/scripts/run_analysis.py --help
```

Expected: scripts print usage/help or argument errors without crashing due to project-root path assumptions.

- [ ] **Step 8: Commit**

```bash
git add .agents/skills
git commit -m "feat: add codex-compatible amazon skills"
```

---

### Task 7: Add Codex Instructions And MCP Config Template

**Files:**
- Create: `AGENTS.md`
- Create: `.codex/config.example.toml`
- Modify: `.gitignore`

- [ ] **Step 1: Update `.gitignore` for local Codex config**

Add:

```gitignore
# Codex local runtime config may contain secrets
/.codex/config.toml
```

Do not ignore `.codex/config.example.toml`.

- [ ] **Step 2: Create `AGENTS.md`**

Create:

```md
# AmazonChat Agent Instructions

## Purpose

AmazonChat is an AI Amazon seller research web app. It uses chat commands to run Amazon product, category, keyword, review, and product-research workflows.

## Default Backend

- Default provider is Codex.
- Use `AGENT_PROVIDER=codex` unless the user explicitly asks for Claude compatibility.
- Use `AGENT_PROVIDER=claude` only for the legacy Claude Agent SDK backend.

## Commands

- `/amazon-analyse {ASIN} {site}`
- `/review-analysis {ASIN} {site}`
- `/keyword-research {ASIN} {site}`
- `/category-selection {category-or-nodeId} {site} --limit N`
- `/product-research "{keyword}" {site}`

Supported sites: US, GB, DE, FR, IN, CA, JP, ES, IT, MX, AE, AU, BR, SA.

## Data Source

Sorftime MCP is the market data source. Do not invent market data when the MCP endpoint is unavailable. Use `SORFTIME_MCP_KEY` together with generated `.mcp.json` or `.codex/config.toml`.

## Reports

Write reports under:

- `reports/`
- `review-analysis-reports/`
- `category-reports/`
- `keyword-reports/`
- `product-research-reports/`

When the web UI cannot show a generated report, copy or link the final report into `reports/` or `review-analysis-reports/`.

## Secrets

Never commit or print API keys. `.env`, `.mcp.json`, and `.codex/config.toml` are local runtime files.

## Verification

Run these after TypeScript or server changes:

```bash
npm run typecheck
npm run build
```
```

- [ ] **Step 3: Create `.codex/config.example.toml`**

Create:

```toml
[mcp_servers.sorftime]
url = "https://mcp.sorftime.com?key=REPLACE_WITH_SORFTIME_KEY"
startup_timeout_sec = 20
tool_timeout_sec = 120
```

- [ ] **Step 4: Verify tracked config does not contain secrets**

Run:

```bash
rg -n "sk-|key=|SORFTIME_MCP_KEY|OPENAI_API_KEY|ANTHROPIC_API_KEY" AGENTS.md .codex/config.example.toml .gitignore
```

Expected: only placeholder/config variable names, no real key values.

- [ ] **Step 5: Commit**

```bash
git add AGENTS.md .codex/config.example.toml .gitignore
git commit -m "feat: add codex project instructions"
```

---

### Task 8: Generate Codex Runtime Config In Entrypoint And Docker

**Files:**
- Modify: `entrypoint.sh`
- Modify: `Dockerfile`

- [ ] **Step 1: Update `entrypoint.sh`**

After `.mcp.json` generation, add:

```bash
# Generate Codex project MCP config from SORFTIME_MCP_KEY for local runtime.
if [ -n "$SORFTIME_MCP_KEY" ]; then
  mkdir -p .codex
  cat > .codex/config.toml << CODEXEOF
[mcp_servers.sorftime]
url = "https://mcp.sorftime.com?key=${SORFTIME_MCP_KEY}"
startup_timeout_sec = 20
tool_timeout_sec = 120
CODEXEOF
  echo "[entrypoint] .codex/config.toml generated"
fi
```

- [ ] **Step 2: Update Dockerfile copies**

Add:

```dockerfile
COPY .agents/ ./.agents/
COPY .codex/config.example.toml ./.codex/config.example.toml
COPY AGENTS.md ./
```

Keep:

```dockerfile
COPY .claude/ ./.claude/
```

- [ ] **Step 3: Verify shell syntax**

Run:

```bash
bash -n entrypoint.sh
```

Expected: no output and exit code 0.

- [ ] **Step 4: Verify build**

Run:

```bash
npm run build
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add entrypoint.sh Dockerfile
git commit -m "feat: generate codex runtime mcp config"
```

---

### Task 9: Update Environment And User Documentation

**Files:**
- Modify: `.env.example`
- Modify: `README.md`
- Modify: `CLOUDFLARE_DEPLOY.md`
- Modify: `Cloudflare-Sandbox-部署改造计划.md`

- [ ] **Step 1: Update `.env.example` with Codex default**

Use this structure:

```env
# Agent provider: codex is default. Set to claude for legacy Claude Agent SDK.
AGENT_PROVIDER=codex

# Codex / OpenAI
OPENAI_API_KEY=your-openai-api-key
CODEX_MODEL=gpt-5.4

# Sorftime MCP
SORFTIME_MCP_KEY=your-sorftime-mcp-key

# Server
PORT=3005

# Claude compatibility only
ANTHROPIC_API_KEY=
ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic
MODEL=deepseek-v4-flash
```

- [ ] **Step 2: Update README architecture**

Replace Claude-only wording with:

```md
Express Server
    ↕ Agent backend selector
Codex Agent Backend (default) / Claude Agent SDK Backend (compatibility)
    ↕ Amazon Skills
Sorftime MCP
```

- [ ] **Step 3: Update README setup**

Document:

```bash
AGENT_PROVIDER=codex
OPENAI_API_KEY=your-openai-api-key
CODEX_MODEL=gpt-5.4
SORFTIME_MCP_KEY=your-sorftime-mcp-key
```

Then add Claude fallback:

```bash
AGENT_PROVIDER=claude
ANTHROPIC_API_KEY=your-key
ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic
MODEL=deepseek-v4-flash
```

- [ ] **Step 4: Update deployment docs**

Replace “Claude Agent SDK only” claims with “Codex default / Claude compatibility”. Mention `.agents/skills`, `.claude/skills`, `.codex/config.toml`, and `.mcp.json`.

- [ ] **Step 5: Verify docs do not include secrets**

Run:

```bash
rg -n "sk-[A-Za-z0-9]|key=[A-Za-z0-9]{12,}|vZdf|8518979" README.md CLOUDFLARE_DEPLOY.md Cloudflare-Sandbox-部署改造计划.md .env.example
```

Expected: no real secrets.

- [ ] **Step 6: Commit**

```bash
git add .env.example README.md CLOUDFLARE_DEPLOY.md Cloudflare-Sandbox-部署改造计划.md
git commit -m "docs: document codex default backend"
```

---

### Task 10: Final Verification

**Files:**
- No new files expected.

- [ ] **Step 1: Run TypeScript verification**

Run:

```bash
npm run typecheck
```

Expected: PASS.

- [ ] **Step 2: Run production build**

Run:

```bash
npm run build
```

Expected: PASS.

- [ ] **Step 3: Run entrypoint syntax check**

Run:

```bash
bash -n entrypoint.sh
```

Expected: PASS.

- [ ] **Step 4: Verify branch and changed files**

Run:

```bash
git status --short --branch
git log --oneline -10
```

Expected: branch is `codex-default-agent-dev`; only intentional tracked changes plus pre-existing untracked docs if they remain.

- [ ] **Step 5: Summarize residual risks**

Include these in final handoff:

- Whether Codex SDK runtime was smoke-tested with a real `OPENAI_API_KEY`.
- Whether Sorftime MCP was tested with a real `SORFTIME_MCP_KEY`.
- Whether Claude compatibility was smoke-tested.

- [ ] **Step 6: Commit any final fixes**

```bash
git add <changed-files>
git commit -m "chore: verify codex default agent migration"
```

Only commit if files changed after previous commits.

---

## Self-Review

- Spec coverage: The plan covers default Codex provider, Claude compatibility, skills migration, Codex instructions, MCP config, Docker, environment docs, health endpoint, and verification.
- Placeholder scan: No task uses unresolved TODO/TBD language. Task 5 requires SDK type inspection because the installed SDK API must be verified from the actual package before implementation.
- Type consistency: `AgentMessage`, `AgentSessionLike`, `AgentProviderName`, and `AgentRuntimeHealth` are defined before use.
