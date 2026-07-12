import crypto from "node:crypto";
import express from "express";
import { createUIMessageStream, pipeUIMessageStreamToResponse, type UIMessage } from "ai";
import { AgentSession } from "../agent-client.js";
import { appendMessage, createConversation, getConversation, type MessageDto } from "../db/repositories/conversations.js";
import { createRun, createToolEvent, finishRunIfRunning, finishRunningToolEvents } from "../db/repositories/runs.js";
import { getRuntimeConfigForWebChat, resolveWebChatFallbackOptions, type RuntimeConfig } from "../settings/runtime-config.js";
import {
  appendAssistantStreamText,
  bindRunArtifacts,
  extractAgentErrorDetail,
  formatAgentRunError,
  isRecord,
  persistAssistantMessage,
  reportSnapshot,
  sleep,
  splitAssistantTextForDisplay,
} from "./chat-run-helpers.js";
import { parseKeywordResearchCommandText, validateWorkflowCommandText } from "./command-validation.js";
import { agentToolMessageToData } from "./codex-event-adapter.js";
import type { ArtifactCreatedData, RunStatusData, ToolEventData } from "./events.js";
import { runKeywordResearchWorkflow } from "./keyword-workflow-runner.js";
import { syncWebAgentReportsToRepo } from "../agents/web-agent-workspace.js";
import { isCodexModel, isCodexReasoningEffort } from "../settings/defaults.js";

export {
  appendAssistantEventText,
  appendAssistantStreamText,
  bindRunArtifacts,
  formatAgentRunError,
  persistAssistantMessage,
  reportSnapshot,
  splitAssistantTextForDisplay,
} from "./chat-run-helpers.js";

type ChatDataParts = {
  "run-status": RunStatusData;
  "tool-event": ToolEventData;
  "artifact-created": ArtifactCreatedData;
};

type ChatMessage = UIMessage<unknown, ChatDataParts>;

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

export function resolveWebChatExecutionConfig(
  payload: unknown,
  runtimeConfig: RuntimeConfig,
): { runtimeConfig: RuntimeConfig; error?: never } | { runtimeConfig?: never; error: string } {
  if (!isRecord(payload) || payload.execution === undefined) return { runtimeConfig };
  if (runtimeConfig.provider !== "codex") {
    return { error: "Model and reasoning overrides are only supported by Codex" };
  }
  if (!isRecord(payload.execution)) return { error: "Invalid execution options" };

  const execution = payload.execution;
  const unknownFields = Object.keys(execution).filter((key) => !["model", "reasoningEffort"].includes(key));
  if (unknownFields.length > 0) return { error: "Unsupported execution option" };
  if (execution.model !== undefined && !isCodexModel(execution.model)) {
    return { error: "Unsupported Codex model" };
  }
  if (execution.reasoningEffort !== undefined && !isCodexReasoningEffort(execution.reasoningEffort)) {
    return { error: "Unsupported Codex reasoning effort" };
  }

  return {
    runtimeConfig: {
      ...runtimeConfig,
      model: execution.model || runtimeConfig.model,
      reasoningEffort: execution.reasoningEffort || runtimeConfig.reasoningEffort,
    },
  };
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

  const baseRuntimeConfig = getRuntimeConfigForWebChat();
  const executionResult = resolveWebChatExecutionConfig(req.body, baseRuntimeConfig);
  if ("error" in executionResult) {
    res.status(400).json({ error: executionResult.error });
    return;
  }
  const runtimeConfig = executionResult.runtimeConfig;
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
    reasoningEffort: runtimeConfig.reasoningEffort,
  });
  const assistantMessageId = crypto.randomUUID();
  let assistantText = "";
  let textPartId: string | null = null;
  let runFinished = false;
  const artifactsBeforeRun = reportSnapshot();

  res.setHeader("x-conversation-id", conversation.id);
  res.setHeader("x-run-id", run.id);

  const keywordCommand = parseKeywordResearchCommandText(userText);
  if (keywordCommand) {
    const stream = createUIMessageStream<ChatMessage>({
      originalMessages: toUiMessages([...previousMessages, userMessage]),
      execute: async ({ writer }) => {
        writer.write({ type: "start", messageId: assistantMessageId });
        try {
          const finalStatus = await runKeywordResearchWorkflow({
            command: keywordCommand,
            conversationId: conversation.id,
            run,
            assistantMessageId,
            runtimeConfig,
            artifactsBeforeRun,
            onEvent: async (event) => {
              if (event.type === "assistant") {
                if (!textPartId) {
                  textPartId = crypto.randomUUID();
                  writer.write({ type: "text-start", id: textPartId });
                }
                for (const delta of splitAssistantTextForDisplay(event.delta)) {
                  writer.write({ type: "text-delta", id: textPartId, delta });
                  if (delta.length > 18) await sleep(16);
                }
              }

              if (event.type === "tool-event") {
                writer.write({
                  type: "data-tool-event",
                  id: event.data.id,
                  data: event.data,
                  transient: false,
                });
              }

              if (event.type === "run-status") {
                writer.write({
                  type: "data-run-status",
                  id: run.id,
                  data: event.data,
                  transient: event.data.status === "running",
                });
              }

              if (event.type === "error") {
                writer.write({ type: "error", errorText: formatAgentRunError(event.errorText) });
              }
            },
          });
          runFinished = finalStatus.status === "completed" || finalStatus.status === "failed" || finalStatus.status === "cancelled";
        } catch (error) {
          const message = extractAgentErrorDetail(error);
          finishRunningToolEvents(run.id, "failed");
          const finishedRun = finishRunIfRunning(run.id, { status: "failed", errorMessage: message });
          runFinished = true;
          writer.write({
            type: "data-run-status",
            id: run.id,
            data: {
              runId: run.id,
              status: finishedRun.status,
              provider: runtimeConfig.provider,
              model: runtimeConfig.model,
              reasoningEffort: runtimeConfig.reasoningEffort,
              error: finishedRun.errorMessage || undefined,
            },
            transient: false,
          });
          writer.write({ type: "error", errorText: formatAgentRunError(message) });
        } finally {
          if (textPartId) writer.write({ type: "text-end", id: textPartId });
          writer.write({ type: "finish", finishReason: runFinished ? "stop" : "other" });
        }
      },
      onError: (error) => formatAgentRunError(error),
    });

    pipeUIMessageStreamToResponse({ response: res, stream });
    return;
  }

  const session = new AgentSession(runtimeConfig);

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
          reasoningEffort: runtimeConfig.reasoningEffort,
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
            const nextAssistantText = appendAssistantStreamText(assistantText, message.content, message.contentMode);
            const deltaText = nextAssistantText.slice(assistantText.length);
            assistantText = nextAssistantText;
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
            const finishedRun = finishRunIfRunning(run.id, {
              status,
              errorMessage: errorDetail,
            });
            const finalStatus = finishedRun.status;
            if (finalStatus === "completed") {
              syncWebAgentReportsToRepo({ workspaceRoot: session.workspaceRoot });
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
                status: finalStatus,
                provider: runtimeConfig.provider,
                model: runtimeConfig.model,
                reasoningEffort: runtimeConfig.reasoningEffort,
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
            const finishedRun = finishRunIfRunning(run.id, { status: "failed", errorMessage: errorDetail });
            runFinished = true;
            writer.write({
              type: "data-run-status",
              id: run.id,
              data: {
                runId: run.id,
                status: finishedRun.status,
                provider: runtimeConfig.provider,
                model: runtimeConfig.model,
                reasoningEffort: runtimeConfig.reasoningEffort,
                error: finishedRun.errorMessage || undefined,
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
        const finishedRun = finishRunIfRunning(run.id, { status: "failed", errorMessage: message });
        runFinished = true;
        writer.write({
          type: "data-run-status",
          id: run.id,
          data: {
            runId: run.id,
            status: finishedRun.status,
            provider: runtimeConfig.provider,
            model: runtimeConfig.model,
            reasoningEffort: runtimeConfig.reasoningEffort,
            error: finishedRun.errorMessage || undefined,
          },
          transient: false,
        });
        writer.write({ type: "error", errorText: formatAgentRunError(message) });
      } finally {
        session.close();
        if (textPartId) writer.write({ type: "text-end", id: textPartId });
        if (!runFinished) {
          finishRunningToolEvents(run.id, "failed");
          finishRunIfRunning(run.id, { status: "cancelled" });
        }
        writer.write({ type: "finish", finishReason: runFinished ? "stop" : "other" });
      }
    },
    onError: (error) => formatAgentRunError(error),
  });

  pipeUIMessageStreamToResponse({ response: res, stream });
});
