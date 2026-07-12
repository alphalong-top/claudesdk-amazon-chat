import { strict as assert } from "node:assert";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { createConversation, getConversation } from "../db/repositories/conversations.js";
import { createRun } from "../db/repositories/runs.js";
import { runMigrations } from "../db/migrate.js";
import { appendAssistantEventText, appendAssistantStreamText, bindRunArtifacts, conversationTitleFrom, extractLastUserText, formatAgentRunError, persistAssistantMessage, resolveWebChatExecutionConfig, splitAssistantTextForDisplay, toUiMessages, validateWebChatRuntimeConfig } from "./chat-route.js";

runMigrations();

test("extractLastUserText reads the final user text from AI SDK messages", () => {
  const text = extractLastUserText({
    messages: [
      { id: "m1", role: "user", parts: [{ type: "text", text: "first" }] },
      { id: "m2", role: "assistant", parts: [{ type: "text", text: "answer" }] },
      { id: "m3", role: "user", parts: [{ type: "text", text: "/product-research helium tank US" }] },
    ],
  });

  assert.equal(text, "/product-research helium tank US");
});

test("extractLastUserText supports plain content fallback", () => {
  const text = extractLastUserText({
    messages: [
      { role: "user", content: "legacy content" },
    ],
  });

  assert.equal(text, "legacy content");
});

test("chat execution overrides only validated Codex model choices", () => {
  const baseConfig = {
    provider: "codex" as const,
    model: "gpt-5.6-terra",
    reasoningEffort: "xhigh" as const,
    providerApiKey: "db-key",
    baseUrl: "https://db.example/v1",
  };
  const result = resolveWebChatExecutionConfig({
    execution: { model: "gpt-5.6-luna", reasoningEffort: "low" },
  }, baseConfig);

  assert.equal(result.error, undefined);
  assert.equal(result.runtimeConfig?.model, "gpt-5.6-luna");
  assert.equal(result.runtimeConfig?.reasoningEffort, "low");
  assert.equal(result.runtimeConfig?.providerApiKey, "db-key");
  assert.equal(result.runtimeConfig?.baseUrl, "https://db.example/v1");
});

test("chat execution rejects unsupported and secret-like override fields", () => {
  const baseConfig = { provider: "codex" as const, model: "gpt-5.6-terra", reasoningEffort: "xhigh" as const };

  assert.equal(
    resolveWebChatExecutionConfig({ execution: { model: "gpt-5.5" } }, baseConfig).error,
    "Unsupported Codex model",
  );
  assert.equal(
    resolveWebChatExecutionConfig({ execution: { model: "gpt-5.6-sol", apiKey: "browser-key" } }, baseConfig).error,
    "Unsupported execution option",
  );
});

test("conversationTitleFrom keeps the full query text visible", () => {
  const title = conversationTitleFrom('/product-research "helium tank for balloons at home" US');
  assert.equal(title, '/product-research "helium tank for balloons at home" US');
});

test("toUiMessages converts persisted messages to text parts", () => {
  const messages = toUiMessages([
    {
      id: "persisted-1",
      conversationId: "conversation-1",
      role: "user",
      content: "hello",
      metadata: {},
      createdAt: 1,
    },
  ]);

  assert.deepEqual(messages, [
    {
      id: "persisted-1",
      role: "user",
      parts: [{ type: "text", text: "hello" }],
    },
  ]);
});

test("validateWebChatRuntimeConfig requires frontend-saved provider key", () => {
  assert.equal(
    validateWebChatRuntimeConfig({
      provider: "codex",
      model: "gpt-5.4",
      sorftimeMcpKey: "db-mcp-key",
    }),
    "请先在系统配置中保存前端专用 AI API Key。Web 聊天不会使用服务器 .env 或本地 Codex 登录态。",
  );

  assert.equal(
    validateWebChatRuntimeConfig({
      provider: "codex",
      model: "gpt-5.4",
      providerApiKey: "db-provider-key",
      sorftimeMcpKey: "db-mcp-key",
    }),
    null,
  );
});

test("validateWebChatRuntimeConfig reports both missing frontend secrets together", () => {
  assert.equal(
    validateWebChatRuntimeConfig({
      provider: "codex",
      model: "gpt-5.4",
    }),
    "请先在系统配置中保存前端专用 AI API Key 和 Sorftime MCP Key。Web 聊天不会使用服务器 .env、本地 Codex 登录态、.mcp.json 或 .codex/config.toml 作为兜底。",
  );
});

test("validateWebChatRuntimeConfig mentions backend fallback when enabled", () => {
  assert.equal(
    validateWebChatRuntimeConfig(
      {
        provider: "codex",
        model: "gpt-5.4",
      },
      {
        allowServerConfigFallback: true,
      },
    ),
    "请先在系统配置中保存前端专用 AI API Key 和 Sorftime MCP Key，或检查后端 WEB_CHAT_ALLOW_SERVER_CONFIG_FALLBACK 对应的服务器 AI/MCP 配置是否齐全。",
  );
});

test("validateWebChatRuntimeConfig requires frontend-saved Sorftime MCP key", () => {
  assert.equal(
    validateWebChatRuntimeConfig({
      provider: "codex",
      model: "gpt-5.4",
      providerApiKey: "db-provider-key",
    }),
    "请先在系统配置中保存 Sorftime MCP Key。Web 聊天不会使用服务器 .env、.mcp.json 或 .codex/config.toml 作为兜底。",
  );
});

test("formatAgentRunError keeps the specific reason visible", () => {
  assert.equal(formatAgentRunError(new Error("Sorftime authentication failed")), "Agent run failed\nSorftime authentication failed");
  assert.equal(formatAgentRunError("timeout while calling MCP"), "Agent run failed\ntimeout while calling MCP");
});

test("splitAssistantTextForDisplay creates readable streaming chunks", () => {
  const chunks = splitAssistantTextForDisplay("第一段内容。 第二段内容需要继续输出。\n\n第三段内容。");

  assert.ok(chunks.length > 1);
  assert.equal(chunks.join(""), "第一段内容。 第二段内容需要继续输出。\n\n第三段内容。");
  assert.ok(chunks.every((chunk) => chunk.length <= 96));
});

test("appendAssistantEventText separates independent assistant events", () => {
  assert.equal(
    appendAssistantEventText("我会先确认数据接口。", "下一步开始采集关键词。"),
    "我会先确认数据接口。\n\n下一步开始采集关键词。",
  );
  assert.equal(appendAssistantEventText("", "第一段。"), "第一段。");
});

test("appendAssistantStreamText appends deltas without adding paragraph breaks", () => {
  assert.equal(
    appendAssistantStreamText("第一段", "继续", "delta"),
    "第一段继续",
  );
  assert.equal(
    appendAssistantStreamText("第一段。", "第二段。", "full"),
    "第一段。\n\n第二段。",
  );
});

test("persistAssistantMessage updates one assistant message for a running chat route", () => {
  const conversation = createConversation({ title: "Running chat route" });
  const run = createRun({ conversationId: conversation.id, provider: "codex", model: "gpt-5.5" });
  const messageId = `assistant-chat-route-${crypto.randomUUID()}`;

  persistAssistantMessage({
    messageId,
    conversationId: conversation.id,
    runId: run.id,
    content: "第一段。",
  });
  persistAssistantMessage({
    messageId,
    conversationId: conversation.id,
    runId: run.id,
    content: "第一段。\n\n第二段。",
  });

  const detail = getConversation(conversation.id);
  assert.equal(detail?.messages.length, 1);
  assert.equal(detail?.messages[0]?.role, "assistant");
  assert.equal(detail?.messages[0]?.content, "第一段。\n\n第二段。");
  assert.equal(detail?.messages[0]?.metadata.runId, run.id);
});

test("bindRunArtifacts attaches newly generated reports to the current conversation and run", () => {
  const previousCwd = process.cwd();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "amazonchat-bind-run-"));
  try {
    process.chdir(root);
    const conversation = createConversation({ title: "Artifact binding" });
    const run = createRun({ conversationId: conversation.id, provider: "codex", model: "gpt-5.5" });
    const reportDir = path.join(root, "product-research-reports", "helium_US_20260627_102030");
    fs.mkdirSync(reportDir, { recursive: true });
    fs.writeFileSync(path.join(reportDir, "report.md"), "# Report");
    const roots = [{ rootDir: path.join(root, "product-research-reports"), publicPrefix: "product-research-reports", reportKind: "product-research" }];

    const bound = bindRunArtifacts({
      before: new Map(),
      conversationId: conversation.id,
      runId: run.id,
      roots,
    });

    const artifact = bound.find((item) => item.mainPath === "product-research-reports/helium_US_20260627_102030/report.md");
    assert.ok(artifact);
    assert.equal(artifact.conversationId, conversation.id);
    assert.equal(artifact.runId, run.id);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("bindRunArtifacts does not bind reports that existed before the run", () => {
  const previousCwd = process.cwd();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "amazonchat-bind-existing-run-"));
  try {
    process.chdir(root);
    const conversation = createConversation({ title: "Existing artifact binding" });
    const run = createRun({ conversationId: conversation.id, provider: "codex", model: "gpt-5.5" });
    const mainPath = "product-research-reports/old_US_20260626_102030/report.md";
    const reportDir = path.join(root, "product-research-reports", "old_US_20260626_102030");
    fs.mkdirSync(reportDir, { recursive: true });
    fs.writeFileSync(path.join(reportDir, "report.md"), "# Old Report");
    const roots = [{ rootDir: path.join(root, "product-research-reports"), publicPrefix: "product-research-reports", reportKind: "product-research" }];

    const bound = bindRunArtifacts({
      before: new Map([[mainPath, Date.now() - 1000]]),
      conversationId: conversation.id,
      runId: run.id,
      roots,
    });

    assert.equal(bound.some((item) => item.mainPath === mainPath), false);
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(root, { recursive: true, force: true });
  }
});
