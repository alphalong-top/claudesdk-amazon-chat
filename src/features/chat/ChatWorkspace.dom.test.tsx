import { strict as assert } from "node:assert";
import { afterEach, beforeEach, test } from "node:test";
import React, { act } from "react";
import { ChatWorkspace } from "./ChatWorkspace";
import { click, input, keyDown, renderReact, setupDom } from "../../test/domTestUtils";

let cleanup: (() => void) | null = null;

beforeEach(() => {
  setupDom();
});

afterEach(() => {
  cleanup?.();
  cleanup = null;
});

test("workflow cards fill the composer without sending a message", async () => {
  const sent: string[] = [];
  const rendered = await renderReact(
    <ChatWorkspace messages={[]} status="ready" onSend={(text) => { sent.push(text); }} onStop={() => undefined} />,
  );
  cleanup = rendered.cleanup;

  const productResearchCard = Array.from(rendered.container.querySelectorAll("button"))
    .find((button) => button.textContent?.includes("产品深度调研"));
  assert.ok(productResearchCard);

  await click(productResearchCard);

  const textarea = rendered.container.querySelector("textarea");
  assert.ok(textarea);
  assert.equal(textarea.value, '/product-research "请输入关键词" US');
  assert.deepEqual(sent, []);
});

test("workflow cards show full command text without ellipsis-only code", async () => {
  const rendered = await renderReact(
    <ChatWorkspace messages={[]} status="ready" onSend={() => undefined} onStop={() => undefined} />,
  );
  cleanup = rendered.cleanup;

  const categoryCard = Array.from(rendered.container.querySelectorAll("button"))
    .find((button) => button.textContent?.includes("品类选品"));
  assert.ok(categoryCard);

  const command = categoryCard.querySelector(".workflow-card-command");
  assert.ok(command);
  assert.equal(command.textContent, "/category-selection 请输入品类词 US --limit 50");
  assert.equal(command.querySelector("code"), null);
});

test("slash command menu fills the selected command before submit", async () => {
  const sent: string[] = [];
  const rendered = await renderReact(
    <ChatWorkspace messages={[]} status="ready" onSend={(text) => { sent.push(text); }} onStop={() => undefined} />,
  );
  cleanup = rendered.cleanup;

  const textarea = rendered.container.querySelector("textarea");
  assert.ok(textarea);
  await input(textarea, "/review");

  const option = Array.from(rendered.container.querySelectorAll("[role='option']"))
    .find((node) => node.textContent?.includes("/review-analysis"));
  assert.ok(option);
  await click(option);

  assert.equal(textarea.value, "/review-analysis 请输入ASIN US");
  assert.deepEqual(sent, []);

  await keyDown(textarea, "Enter");
  assert.deepEqual(sent, ["/review-analysis 请输入ASIN US"]);
});

test("renders run status and detailed failure context", async () => {
  const rendered = await renderReact(
    <ChatWorkspace
      messages={[]}
      status="ready"
      error="Agent run failed\nSorftime authentication failed"
      runStatus={{
        runId: "run-1",
        status: "failed",
        provider: "codex",
        model: "gpt-5.4",
        error: "Sorftime authentication failed",
        durationMs: 1200,
      }}
      onSend={() => undefined}
      onStop={() => undefined}
    />,
  );
  cleanup = rendered.cleanup;

  assert.equal(rendered.container.textContent?.includes("Sorftime authentication failed"), true);
  assert.equal(rendered.container.textContent?.includes("run-1"), false);
  assert.equal(rendered.container.textContent?.includes("gpt-5.4"), false);
});

test("renders failure reason from run status even without top-level error", async () => {
  const rendered = await renderReact(
    <ChatWorkspace
      messages={[]}
      status="ready"
      runStatus={{
        runId: "run-2",
        status: "failed",
        provider: "codex",
        model: "gpt-5.4",
        error: "timeout while calling MCP",
      }}
      onSend={() => undefined}
      onStop={() => undefined}
    />,
  );
  cleanup = rendered.cleanup;

  assert.equal(rendered.container.textContent?.includes("timeout while calling MCP"), true);
  assert.equal(rendered.container.querySelector("[role='alert']") !== null, true);
});

test("shows a compact pending assistant state while waiting for streamed text", async () => {
  const rendered = await renderReact(
    <ChatWorkspace
      messages={[
        {
          id: "user-1",
          role: "user",
          parts: [{ type: "text", text: "/product-research helium tank US" }],
        },
      ]}
      status="streaming"
      onSend={() => undefined}
      onStop={() => undefined}
    />,
  );
  cleanup = rendered.cleanup;

  assert.equal(rendered.container.textContent?.includes("正在生成回答"), true);
  assert.equal(rendered.container.querySelector(".typing-dots") !== null, true);
});

test("keeps separate assistant text parts readable", async () => {
  const rendered = await renderReact(
    <ChatWorkspace
      messages={[
        {
          id: "assistant-1",
          role: "assistant",
          parts: [
            { type: "text", text: "我会先确认数据接口。" },
            { type: "text", text: "下一步开始采集关键词。" },
          ],
        },
      ]}
      status="ready"
      onSend={() => undefined}
      onStop={() => undefined}
    />,
  );
  cleanup = rendered.cleanup;

  const paragraphs = Array.from(rendered.container.querySelectorAll(".chat-message.assistant .message-body p"));
  assert.equal(paragraphs.length, 2);
  assert.equal(paragraphs[0]?.textContent, "我会先确认数据接口。");
  assert.equal(paragraphs[1]?.textContent, "下一步开始采集关键词。");
});

test("smooths large streaming assistant chunks before showing the full text", async () => {
  const longChunk = [
    "我会先确认当前可用的数据接口和项目内调研脚本，再围绕种子词做关键词扩展。",
    "如果接口不可用，我会明确区分语言判断和真实市场数据，避免把猜测当成结论。",
    "中间会优先排除看似相关但用途不同的词，并保留证据链。",
    "最终结论会整理成报告和可复核的关键词清单。",
  ].join("");
  const rendered = await renderReact(
    <ChatWorkspace
      messages={[
        {
          id: "assistant-1",
          role: "assistant",
          parts: [{ type: "text", text: longChunk }],
        },
      ]}
      status="streaming"
      onSend={() => undefined}
      onStop={() => undefined}
    />,
  );
  cleanup = rendered.cleanup;

  assert.equal(rendered.container.textContent?.includes("最终结论"), false);

  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 500));
  });

  assert.equal(rendered.container.textContent?.includes("最终结论"), true);
});
