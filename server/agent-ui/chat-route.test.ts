import { strict as assert } from "node:assert";
import { test } from "node:test";
import { extractLastUserText, toUiMessages, validateWebChatRuntimeConfig } from "./chat-route.js";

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
