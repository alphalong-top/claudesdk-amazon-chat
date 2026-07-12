import { strict as assert } from "node:assert";
import { afterEach, beforeEach, test } from "node:test";
import React, { act } from "react";
import { SettingsPage } from "./SettingsPage";
import { click, renderReact, setupDom } from "../../test/domTestUtils";

let cleanup: (() => void) | null = null;

beforeEach(() => {
  setupDom();
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url === "/api/settings") {
      return Response.json({
        defaults: {
          providers: [
            {
              provider: "codex",
              label: "Codex",
              defaultBaseUrl: "https://api.openai.com/v1",
              recommendedModels: ["gpt-5.6-terra", "gpt-5.6-sol", "gpt-5.6-luna"],
              reasoningEfforts: [
                { value: "low", label: "Low" },
                { value: "medium", label: "Medium" },
                { value: "high", label: "High" },
                { value: "xhigh", label: "Extra high" },
              ],
              defaultReasoningEffort: "xhigh",
            },
          ],
        },
        provider: { provider: "codex", model: "gpt-5.6-terra", reasoningEffort: "xhigh", baseUrl: "https://api.openai.com/v1" },
        sorftime: { mcpUrl: "https://mcp.sorftime.com" },
        runtime: {
          webChatFallback: {
            enabled: true,
            ai: true,
            mcp: true,
            description: "允许 Web 聊天在缺少前端配置时使用后端配置兜底。",
          },
        },
        secrets: {
          providerApiKey: { hasSecret: true, preview: "sk-***1234" },
          sorftimeMcpKey: { hasSecret: false, preview: null },
        },
      });
    }
    if (url.endsWith("/test") && init?.method === "POST") {
      return Response.json({ ok: true, message: "测试完成" });
    }
    return Response.json({ secret: { hasSecret: true, preview: "***saved" } });
  };
});

afterEach(() => {
  cleanup?.();
  cleanup = null;
});

test("settings page exposes fallback state and closes as a modal panel", async () => {
  let closed = false;
  const rendered = await renderReact(<SettingsPage onClose={() => { closed = true; }} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const text = rendered.container.textContent || "";
  assert.match(text, /系统配置/);
  assert.match(text, /Web 聊天后端兜底/);
  assert.match(text, /AI 开启/);
  assert.match(text, /MCP 开启/);
  assert.match(text, /sk-\*\*\*1234/);
  assert.match(text, /保存 AI 配置/);
  assert.match(text, /保存 Sorftime 配置/);

  const closeButton = Array.from(rendered.container.querySelectorAll("button"))
    .find((button) => button.textContent === "关闭");
  assert.ok(closeButton);
  await click(closeButton);
  assert.equal(closed, true);
});

test("settings page keeps save buttons visible inside the modal", async () => {
  const rendered = await renderReact(<SettingsPage onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const text = rendered.container.textContent || "";
  assert.match(text, /保存 AI 配置/);
  assert.match(text, /保存 Sorftime 配置/);
  assert.match(text, /测试/);
  assert.equal(rendered.container.querySelector(".settings-actions") !== null, true);
});

test("settings page exposes constrained GPT-5.6 and reasoning selectors", async () => {
  const rendered = await renderReact(<SettingsPage onClose={() => undefined} />);
  cleanup = rendered.cleanup;
  await new Promise((resolve) => setTimeout(resolve, 20));

  const selects = Array.from(rendered.container.querySelectorAll<HTMLSelectElement>("select"));
  const model = selects.find((select) => select.value === "gpt-5.6-terra");
  const reasoning = selects.find((select) => select.value === "xhigh");
  assert.ok(model);
  assert.ok(reasoning);
  assert.deepEqual(Array.from(model.options).map((option) => option.value), [
    "gpt-5.6-terra",
    "gpt-5.6-sol",
    "gpt-5.6-luna",
  ]);
  assert.deepEqual(Array.from(reasoning.options).map((option) => option.value), ["low", "medium", "high", "xhigh"]);
  assert.equal(rendered.container.textContent?.includes("Ultra"), false);
  assert.equal(rendered.container.textContent?.includes("Max"), false);

  await act(async () => {
    reasoning.value = "high";
    reasoning.dispatchEvent(new Event("change", { bubbles: true }));
  });
  assert.equal(reasoning.value, "high");
});
