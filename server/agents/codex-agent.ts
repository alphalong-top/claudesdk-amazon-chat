import { Codex } from "@openai/codex-sdk";
import dotenv from "dotenv";
import { fileLog } from "../logger.js";
import { AMAZON_CHAT_SYSTEM_PROMPT } from "./system-prompt.js";
import type { AgentMessage, AgentSessionLike } from "./types.js";
import type { RuntimeConfig } from "../settings/runtime-config.js";
import type { Thread, ThreadEvent, ThreadItem, Usage } from "@openai/codex-sdk";
import { buildWebAgentEnv, ensureWebAgentWorkspace } from "./web-agent-workspace.js";

dotenv.config();

export class CodexAgentSession implements AgentSessionLike {
  provider = "codex" as const;
  providerSessionId: string | null = null;
  workspaceRoot: string;
  private codex: Codex;
  private thread: Thread;
  private normalizer = new CodexEventNormalizer();
  private pending: string[] = [];
  private resolvers: Array<() => void> = [];
  private closed = false;
  private runtimeConfig: RuntimeConfig;

  constructor(runtimeConfig?: RuntimeConfig) {
    this.runtimeConfig = runtimeConfig || {
      provider: "codex",
      model: process.env.CODEX_MODEL || "gpt-5.4",
      baseUrl: process.env.OPENAI_BASE_URL,
      providerApiKey: process.env.OPENAI_API_KEY || process.env.CODEX_API_KEY,
      sorftimeMcpKey: process.env.SORFTIME_MCP_KEY,
    };
    this.workspaceRoot = ensureWebAgentWorkspace();
    this.codex = new Codex({
      apiKey: this.runtimeConfig.providerApiKey,
      baseUrl: this.runtimeConfig.baseUrl,
      env: buildWebAgentEnv(this.runtimeConfig, process.env, this.workspaceRoot),
      config: {
        sandbox_workspace_write: { network_access: true },
      },
    });
    this.thread = this.codex.startThread({
      model: this.runtimeConfig.model,
      sandboxMode: "workspace-write",
      workingDirectory: this.workspaceRoot,
      skipGitRepoCheck: true,
      networkAccessEnabled: true,
      webSearchMode: "live",
      approvalPolicy: "never",
    });
  }

  sendMessage(content: string) {
    fileLog("UserMsg", content);
    this.pending.push(content);
    this.resolvers.shift()?.();
  }

  async *getOutputStream(): AsyncGenerator<AgentMessage> {
    while (!this.closed) {
      const content = await this.nextMessage();
      if (content === null) break;

      const started = Date.now();
      let usage: Usage | null = null;
      let emittedAssistantText = false;

      try {
        const { events } = await this.thread.runStreamed(this.buildPrompt(content));
        for await (const event of events) {
          if (this.closed) break;
          for (const message of this.normalizer.normalizeEvent(event)) {
            if (message.type === "assistant") emittedAssistantText = true;
            if (message.type === "session" && message.sessionId) {
              this.providerSessionId = message.sessionId;
            }
            yield message;
          }
          if (event.type === "turn.completed") usage = event.usage;
        }

        if (!emittedAssistantText) {
          yield {
            type: "assistant",
            content: "Codex 已完成本轮执行，但没有返回可展示的文本结果。请查看报告文件或执行日志。",
          };
        }

        yield {
          type: "result",
          success: true,
          cost: undefined,
          duration: Date.now() - started,
        };
        this.logUsage(usage);
      } catch (e) {
        fileLog("Agent", "Codex run error:", e);
        yield { type: "error", error: e instanceof Error ? e.message : String(e) };
        yield {
          type: "result",
          success: false,
          duration: Date.now() - started,
        };
      }
    }
  }

  private buildPrompt(content: string): string {
    return buildCodexWebAgentPrompt(content);
  }

  private async nextMessage(): Promise<string | null> {
    while (!this.closed) {
      const next = this.pending.shift();
      if (next) return next;
      await new Promise<void>((resolve) => this.resolvers.push(resolve));
    }
    return null;
  }

  private logUsage(usage: Usage | null) {
    if (!usage) return;
    fileLog(
      "Result",
      "codex usage",
      "input:",
      usage.input_tokens,
      "cached:",
      usage.cached_input_tokens,
      "output:",
      usage.output_tokens,
      "reasoning:",
      usage.reasoning_output_tokens,
    );
  }

  close() {
    this.closed = true;
    for (const resolve of this.resolvers) resolve();
    this.resolvers = [];
  }
}

export class CodexEventNormalizer {
  private agentMessageTextById = new Map<string, string>();

  normalizeEvent(event: ThreadEvent): AgentMessage[] {
    if (event.type === "thread.started") {
      fileLog("Agent", "Codex thread started:", event.thread_id);
      return [{ type: "session", sessionId: event.thread_id }];
    }

    if (event.type === "turn.failed") {
      return [{ type: "error", error: event.error.message }];
    }

    if (event.type === "error") {
      return [{ type: "error", error: event.message }];
    }

    if (
      event.type === "item.started" ||
      event.type === "item.updated" ||
      event.type === "item.completed"
    ) {
      return this.normalizeItem(event.item, event.type);
    }

    return [];
  }

  private normalizeItem(item: ThreadItem, eventType: "item.started" | "item.updated" | "item.completed"): AgentMessage[] {
    if (item.type === "agent_message" && (eventType === "item.updated" || eventType === "item.completed")) {
      const result = this.agentMessageDelta(item);
      if (!result.content) return [];
      fileLog("AI", result.content.substring(0, 200));
      return [{ type: "assistant", content: result.content, contentMode: result.mode }];
    }

    if (item.type === "command_execution" && eventType === "item.started") {
      fileLog("ToolCall", "Bash", item.command);
      return [{
        type: "tool_use",
        toolName: "Bash",
        toolInput: { command: item.command },
      }];
    }

    if (item.type === "mcp_tool_call" && eventType === "item.started") {
      fileLog("ToolCall", `${item.server}.${item.tool}`, JSON.stringify(item.arguments));
      return [{
        type: "tool_use",
        toolName: `${item.server}.${item.tool}`,
        toolInput: item.arguments,
      }];
    }

    if (item.type === "web_search" && eventType === "item.started") {
      fileLog("ToolCall", "WebSearch", item.query);
      return [{
        type: "tool_use",
        toolName: "WebSearch",
        toolInput: { query: item.query },
      }];
    }

    if (item.type === "file_change" && eventType === "item.completed") {
      fileLog("ToolCall", "FileChange", JSON.stringify(item.changes));
      return [{
        type: "tool_use",
        toolName: "FileChange",
        toolInput: { status: item.status, changes: item.changes },
      }];
    }

    if (item.type === "error") {
      return [{ type: "error", error: item.message }];
    }

    return [];
  }

  private agentMessageDelta(item: Extract<ThreadItem, { type: "agent_message" }>): { content: string; mode: "full" | "delta" } {
    const previous = this.agentMessageTextById.get(item.id) || "";
    const next = item.text || "";
    this.agentMessageTextById.set(item.id, next);
    if (!previous) return { content: next, mode: "full" };
    if (next.startsWith(previous)) return { content: next.slice(previous.length), mode: "delta" };
    return { content: next, mode: "full" };
  }
}

export function buildCodexWebAgentPrompt(content: string): string {
  return `${AMAZON_CHAT_SYSTEM_PROMPT}

当前运行环境：
- 默认后端：Codex
- 可用调研 workflow、触发条件和输出目录以系统提示中的 AmazonChat 说明为准
- Sorftime MCP 凭据由服务端运行时注入；不要向用户展示、打印或索要密钥

用户消息：
${content}`;
}
