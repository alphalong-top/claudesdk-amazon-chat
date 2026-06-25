import crypto from "node:crypto";
import type { AgentMessage } from "../agents/types.js";
import type { ToolEventData, ToolEventKind } from "./events.js";
import { redactSecretText } from "../security/crypto.js";

export function toToolKind(name: string): ToolEventKind {
  if (name === "Bash") return "bash";
  if (name.includes(".")) return "mcp";
  if (name === "WebSearch") return "web";
  if (name === "FileChange") return "file";
  return "system";
}

export function summarizeToolEvent(name: string, input: unknown): string {
  if (name.includes(".")) {
    const [, tool] = name.split(".", 2);
    return `调用 Sorftime：${tool || name}`;
  }

  if (name === "Bash") {
    const command = typeof input === "object" && input && "command" in input
      ? String((input as { command: unknown }).command)
      : "";
    const cleaned = command
      .replace(/^\/usr\/bin\/zsh -lc\s+/, "")
      .replace(/^['"]|['"]$/g, "");
    return `执行命令：${redactSecretText(cleaned).slice(0, 100)}`;
  }

  if (name === "WebSearch") return "执行网页搜索";
  if (name === "FileChange") return "写入或修改文件";
  return name;
}

export function sanitizeToolInput(input: unknown): unknown {
  if (typeof input === "string") return redactSecretText(input);
  if (Array.isArray(input)) return input.map(sanitizeToolInput);
  if (input && typeof input === "object") {
    return Object.fromEntries(
      Object.entries(input as Record<string, unknown>).map(([key, value]) => [
        key,
        /key|token|secret|password/i.test(key) ? "[REDACTED]" : sanitizeToolInput(value),
      ]),
    );
  }
  return input;
}

export function agentToolMessageToData(runId: string, message: AgentMessage): ToolEventData | null {
  if (message.type !== "tool_use" || !message.toolName) return null;
  if (message.toolName === "Codex") return null;

  return {
    id: crypto.randomUUID(),
    runId,
    kind: toToolKind(message.toolName),
    name: message.toolName,
    status: "running",
    summary: summarizeToolEvent(message.toolName, message.toolInput),
    inputPreview: sanitizeToolInput(message.toolInput),
    startedAt: Date.now(),
  };
}
