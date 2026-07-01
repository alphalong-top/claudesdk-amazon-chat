import crypto from "node:crypto";
import express from "express";
import { createUIMessageStream, pipeUIMessageStreamToResponse, type UIMessage } from "ai";
import { AgentSession } from "../agent-client.js";
import { appendMessage, createConversation, getConversation, upsertMessage, type MessageDto } from "../db/repositories/conversations.js";
import { bindArtifactsToRun } from "../db/repositories/artifacts.js";
import { createRun, createToolEvent, finishRun, finishRunningToolEvents } from "../db/repositories/runs.js";
import { ingestReports } from "../reports/ingest.js";
import type { ReportRoot } from "../reports/scan.js";
import { getRuntimeConfigForWebChat, resolveWebChatFallbackOptions, type RuntimeConfig } from "../settings/runtime-config.js";
import { redactSecretText } from "../security/crypto.js";
import { validateWorkflowCommandText } from "./command-validation.js";
import { agentToolMessageToData } from "./codex-event-adapter.js";
import type { ArtifactCreatedData, RunStatusData, ToolEventData } from "./events.js";

type ChatDataParts = {
  "run-status": RunStatusData;
  "tool-event": ToolEventData;
  "artifact-created": ArtifactCreatedData;
};

type ChatMessage = UIMessage<unknown, ChatDataParts>;

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function extractTextFromMessage(message: unknown): string {
  if (!isRecord(message)) return "";

  if (typeof message.content === "string") return message.content.trim();

  if (Array.isArray(message.parts)) {
    return message.parts
      .map((part) => {
        if (!isRecord(part)) return "";
        if (part.type === "text" && typeof part.text === "string") return part.text;
        return "";
      })
      .join("")
      .trim();
  }

  return "";
}

export function extractLastUserText(payload: unknown): string {
  if (!isRecord(payload) || !Array.isArray(payload.messages)) return "";

  for (let index = payload.messages.length - 1; index >= 0; index -= 1) {
    const message = payload.messages[index];
    if (isRecord(message) && message.role === "user") {
      const text = extractTextFromMessage(message);
      if (text) return text;
    }
  }

  return "";
}

export function toUiMessages(messages: MessageDto[]): ChatMessage[] {
  return messages.map((message) => ({
    id: message.id,
    role: message.role,
    parts: [{ type: "text", text: message.content }],
  }));
}

export function conversationTitleFrom(text: string): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return "新会话";
  return normalized;
}

function getConversationId(payload: unknown): string | null {
  if (!isRecord(payload)) return null;
  return typeof payload.conversationId === "string" ? payload.conversationId : null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function reportSnapshot(roots?: ReportRoot[]): Map<string, number> {
  return new Map(ingestReports(roots).map((artifact) => [artifact.mainPath, artifact.updatedAt]));
}

export function bindRunArtifacts(input: { before: Map<string, number>; conversationId: string; runId: string; roots?: ReportRoot[] }) {
  const after = ingestReports(input.roots);
  const changedArtifactIds = after
    .filter((artifact) => !input.before.has(artifact.mainPath))
    .map((artifact) => artifact.id);

  return bindArtifactsToRun({
    artifactIds: changedArtifactIds,
    conversationId: input.conversationId,
    runId: input.runId,
  });
}

export function persistAssistantMessage(input: { messageId: string; conversationId: string; runId: string; content: string }) {
  const content = input.content.trim();
  if (!content) return null;
  return upsertMessage({
    id: input.messageId,
    conversationId: input.conversationId,
    role: "assistant",
    content,
    metadata: { runId: input.runId },
  });
}

export function appendAssistantEventText(existing: string, next: string): string {
  const current = existing.trimEnd();
  const incoming = next.trim();
  if (!incoming) return current;
  if (!current) return incoming;
  if (current.endsWith("\n\n")) return `${current}${incoming}`;
  return `${current}\n\n${incoming}`;
}

export function splitAssistantTextForDisplay(text: string): string[] {
  const chunks: string[] = [];
  const normalized = text.replace(/\r\n/g, "\n");
  let index = 0;

  while (index < normalized.length) {
    const remaining = normalized.slice(index);
    const matches = [
      remaining.search(/\n{2,}/),
      remaining.search(/[。！？.!?]\s+/),
      remaining.search(/\n/),
    ].filter((value) => value >= 0 && value <= 96);
    const size = matches.length ? Math.min(...matches) + 1 : Math.min(72, remaining.length);
    chunks.push(remaining.slice(0, size));
    index += size;
  }

  return chunks.filter(Boolean);
}

function extractAgentErrorDetail(error: unknown): string {
  if (error instanceof Error) return redactSecretText(error.message).trim();
  if (typeof error === "string") return redactSecretText(error).trim();
  if (isRecord(error) && typeof error.message === "string") return redactSecretText(error.message).trim();
  return redactSecretText(String(error)).trim();
}

export function formatAgentRunError(error: unknown): string {
  const detail = extractAgentErrorDetail(error);
  return detail ? `Agent run failed\n${detail}` : "Agent run failed";
}

export function validateWebChatRuntimeConfig(
  runtimeConfig: RuntimeConfig,
  options: { allowServerConfigFallback?: boolean } = {},
): string | null {
  if (options.allowServerConfigFallback && (!runtimeConfig.providerApiKey || !runtimeConfig.sorftimeMcpKey)) {
    return "请先在系统配置中保存前端专用 AI API Key 和 Sorftime MCP Key，或检查后端 WEB_CHAT_ALLOW_SERVER_CONFIG_FALLBACK 对应的服务器 AI/MCP 配置是否齐全。";
  }

  if (!runtimeConfig.providerApiKey && !runtimeConfig.sorftimeMcpKey) {
    return "请先在系统配置中保存前端专用 AI API Key 和 Sorftime MCP Key。Web 聊天不会使用服务器 .env、本地 Codex 登录态、.mcp.json 或 .codex/config.toml 作为兜底。";
  }
  if (!runtimeConfig.providerApiKey) {
    return "请先在系统配置中保存前端专用 AI API Key。Web 聊天不会使用服务器 .env 或本地 Codex 登录态。";
  }
  if (!runtimeConfig.sorftimeMcpKey) {
    return "请先在系统配置中保存 Sorftime MCP Key。Web 聊天不会使用服务器 .env、.mcp.json 或 .codex/config.toml 作为兜底。";
  }
  return null;
}

export const chatRouter = express.Router();

chatRouter.post("/", async (req, res) => {
  const userText = extractLastUserText(req.body);
  if (!userText) {
    res.status(400).json({ error: "No user message found" });
    return;
  }

  const commandError = validateWorkflowCommandText(userText);
  if (commandError) {
    res.status(commandError.status).json(commandError);
    return;
  }

  const requestedConversationId = getConversationId(req.body);
  const existingConversation = requestedConversationId ? getConversation(requestedConversationId) : null;
  if (requestedConversationId && !existingConversation) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  const runtimeConfig = getRuntimeConfigForWebChat();
  const fallbackOptions = resolveWebChatFallbackOptions(process.env);
  const configError = validateWebChatRuntimeConfig(runtimeConfig, {
    allowServerConfigFallback: fallbackOptions.allowEnvProviderFallback || fallbackOptions.allowEnvSorftimeFallback,
  });
  if (configError) {
    res.status(428).json({ error: configError });
    return;
  }

  const conversation = existingConversation || createConversation({ title: conversationTitleFrom(userText) });
  const previousMessages = existingConversation?.messages || [];
  const userMessage = appendMessage({
    conversationId: conversation.id,
    role: "user",
    content: userText,
  });

  const run = createRun({
    conversationId: conversation.id,
    provider: runtimeConfig.provider,
    model: runtimeConfig.model,
  });
  const assistantMessageId = crypto.randomUUID();
  const session = new AgentSession(runtimeConfig);
  let assistantText = "";
  let textPartId: string | null = null;
  let runFinished = false;
  const artifactsBeforeRun = reportSnapshot();

  res.setHeader("x-conversation-id", conversation.id);
  res.setHeader("x-run-id", run.id);

  const stream = createUIMessageStream<ChatMessage>({
    originalMessages: toUiMessages([...previousMessages, userMessage]),
    execute: async ({ writer }) => {
      writer.write({ type: "start", messageId: assistantMessageId });
      writer.write({
        type: "data-run-status",
        id: run.id,
        data: {
          runId: run.id,
          status: "running",
          provider: runtimeConfig.provider,
          model: runtimeConfig.model,
        },
        transient: true,
      });

      try {
        session.sendMessage(userText);

        for await (const message of session.getOutputStream()) {
          if (message.type === "assistant" && message.content) {
            if (!textPartId) {
              textPartId = crypto.randomUUID();
              writer.write({ type: "text-start", id: textPartId });
            }
            const deltaText = assistantText ? appendAssistantEventText(assistantText, message.content).slice(assistantText.length) : message.content;
            assistantText = appendAssistantEventText(assistantText, message.content);
            persistAssistantMessage({
              messageId: assistantMessageId,
              conversationId: conversation.id,
              runId: run.id,
              content: assistantText,
            });
            for (const delta of splitAssistantTextForDisplay(deltaText)) {
              writer.write({ type: "text-delta", id: textPartId, delta });
              if (delta.length > 18) await sleep(16);
            }
          }

          if (message.type === "tool_use") {
            const toolEvent = agentToolMessageToData(run.id, message);
            if (toolEvent) {
              createToolEvent({ ...toolEvent, conversationId: conversation.id });
              writer.write({
                type: "data-tool-event",
                id: toolEvent.id,
                data: toolEvent,
                transient: false,
              });
            }
          }

          if (message.type === "result") {
            const status = message.success ? "completed" : "failed";
            finishRunningToolEvents(run.id, message.success ? "done" : "failed");
            const errorDetail = message.success ? undefined : "Agent run failed";
            const finishedRun = finishRun(run.id, {
              status,
              errorMessage: errorDetail,
            });
            if (message.success) {
              bindRunArtifacts({
                before: artifactsBeforeRun,
                conversationId: conversation.id,
                runId: run.id,
              });
            }
            runFinished = true;
            writer.write({
              type: "data-run-status",
              id: run.id,
              data: {
                runId: run.id,
                status,
                provider: runtimeConfig.provider,
                model: runtimeConfig.model,
                durationMs: message.duration,
                error: finishedRun.errorMessage || undefined,
              },
              transient: false,
            });
            break;
          }

          if (message.type === "error") {
            finishRunningToolEvents(run.id, "failed");
            const errorDetail = extractAgentErrorDetail(message.error || "unknown agent error");
            finishRun(run.id, { status: "failed", errorMessage: errorDetail });
            runFinished = true;
            writer.write({
              type: "data-run-status",
              id: run.id,
              data: {
                runId: run.id,
                status: "failed",
                provider: runtimeConfig.provider,
                model: runtimeConfig.model,
                error: errorDetail,
              },
              transient: false,
            });
            writer.write({ type: "error", errorText: formatAgentRunError(errorDetail) });
            break;
          }
        }
      } catch (error) {
        const message = extractAgentErrorDetail(error);
        finishRunningToolEvents(run.id, "failed");
        finishRun(run.id, { status: "failed", errorMessage: message });
        runFinished = true;
        writer.write({
          type: "data-run-status",
          id: run.id,
          data: {
            runId: run.id,
            status: "failed",
            provider: runtimeConfig.provider,
            model: runtimeConfig.model,
            error: message,
          },
          transient: false,
        });
        writer.write({ type: "error", errorText: formatAgentRunError(message) });
      } finally {
        session.close();
        if (textPartId) writer.write({ type: "text-end", id: textPartId });
        if (!runFinished) {
          finishRunningToolEvents(run.id, "failed");
          finishRun(run.id, { status: "cancelled" });
        }
        writer.write({ type: "finish", finishReason: runFinished ? "stop" : "other" });
      }
    },
    onError: (error) => formatAgentRunError(error),
  });

  pipeUIMessageStreamToResponse({ response: res, stream });
});
