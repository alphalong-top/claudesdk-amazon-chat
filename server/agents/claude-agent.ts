import { query } from "@anthropic-ai/claude-agent-sdk";
import path from "path";
import dotenv from "dotenv";
import { MessageQueue } from "../message-queue.js";
import { fileLog } from "../logger.js";
import { AMAZON_CHAT_SYSTEM_PROMPT } from "./system-prompt.js";
import type { AgentMessage, AgentSessionLike } from "./types.js";

dotenv.config();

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
          allowedTools: [
            "Skill", "Task", "Bash",
            "Read", "Write", "Glob", "Grep",
            "WebSearch", "TodoWrite",
          ],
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
