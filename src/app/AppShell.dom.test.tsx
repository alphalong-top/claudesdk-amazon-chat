import { strict as assert } from "node:assert";
import { afterEach, beforeEach, test } from "node:test";
import React from "react";
import { AppShell } from "./AppShell";
import { click, input, keyDown, renderReact, setupDom } from "../test/domTestUtils";

let cleanup: (() => void) | null = null;

function wait(ms = 20) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function uiMessageStreamResponse(conversationId: string) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "start", messageId: "assistant-1" })}\n\n`));
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "text-start", id: "text-1" })}\n\n`));
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "text-delta", id: "text-1", delta: "可以，我会帮你调研。" })}\n\n`));
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "text-end", id: "text-1" })}\n\n`));
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "finish", finishReason: "stop" })}\n\n`));
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream",
      "x-conversation-id": conversationId,
    },
  });
}

function conversationListItem(id: string, title = id) {
  return {
    id,
    title,
    status: "active",
    createdAt: Date.parse("2026-06-26T10:00:00Z"),
    updatedAt: Date.parse("2026-06-26T10:10:00Z"),
  };
}

beforeEach(() => {
  setupDom();
});

afterEach(() => {
  cleanup?.();
  cleanup = null;
});

test("new research starts an unsaved draft instead of creating an empty conversation", async () => {
  const calls: Array<{ url: string; method: string }> = [];
  globalThis.fetch = async (input, init) => {
    calls.push({ url: String(input), method: init?.method || "GET" });
    if (String(input) === "/api/conversations") return Response.json([]);
    if (String(input) === "/api/artifacts") return Response.json([]);
    return new Response("not found", { status: 404 });
  };

  const rendered = await renderReact(<AppShell />);
  cleanup = rendered.cleanup;
  await wait();

  const newResearchButton = Array.from(rendered.container.querySelectorAll("button"))
    .find((button) => button.textContent === "新建调研");
  assert.ok(newResearchButton);

  await click(newResearchButton);
  await wait();

  assert.equal(calls.some((call) => call.url === "/api/conversations" && call.method === "POST"), false);
  assert.equal(rendered.container.textContent?.includes("暂无已保存会话。"), true);
});

test("initial load stays on a blank draft when no remembered conversation exists", async () => {
  let loadedHistoricalConversation = false;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url === "/api/conversations") {
      return Response.json([
        {
          id: "historical-conversation",
          title: "历史调研",
          status: "active",
          createdAt: Date.parse("2026-06-26T10:00:00Z"),
          updatedAt: Date.parse("2026-06-26T10:10:00Z"),
        },
      ]);
    }
    if (url === "/api/artifacts") return Response.json([]);
    if (url === "/api/conversations/historical-conversation") {
      loadedHistoricalConversation = true;
      return Response.json({
        id: "historical-conversation",
        title: "历史调研",
        status: "active",
        createdAt: Date.parse("2026-06-26T10:00:00Z"),
        updatedAt: Date.parse("2026-06-26T10:10:00Z"),
        messages: [{ id: "message-1", conversationId: "historical-conversation", role: "user", content: "旧消息", metadata: {}, createdAt: Date.parse("2026-06-26T10:01:00Z") }],
      });
    }
    return new Response("not found", { status: 404 });
  };

  const rendered = await renderReact(<AppShell />);
  cleanup = rendered.cleanup;
  await wait();

  assert.equal(rendered.container.textContent?.includes("选择一个工作流开始"), true);
  assert.equal(rendered.container.textContent?.includes("历史调研"), true);
  assert.equal(loadedHistoricalConversation, false);
  assert.equal(window.localStorage.getItem("amazonchat.activeConversationId"), null);
});

test("initial load opens the conversation named in the URL", async () => {
  setupDom("http://localhost/?conversation=url-conversation");
  let loadedConversationId: string | null = null;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url === "/api/conversations") return Response.json([conversationListItem("url-conversation", "URL 会话")]);
    if (url === "/api/artifacts") return Response.json([]);
    if (url === "/api/conversations/url-conversation") {
      loadedConversationId = "url-conversation";
      return Response.json({
        ...conversationListItem("url-conversation", "URL 会话"),
        messages: [{ id: "message-1", conversationId: "url-conversation", role: "user", content: "URL 打开的旧消息", metadata: {}, createdAt: Date.parse("2026-06-26T10:01:00Z") }],
      });
    }
    return new Response("not found", { status: 404 });
  };

  const rendered = await renderReact(<AppShell />);
  cleanup = rendered.cleanup;
  await wait();

  assert.equal(loadedConversationId, "url-conversation");
  assert.equal(rendered.container.textContent?.includes("URL 打开的旧消息"), true);
  assert.equal(window.location.search, "?conversation=url-conversation");
});

test("first message activates the conversation id returned by chat response", async () => {
  const chatBodies: Array<Record<string, unknown>> = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url === "/api/conversations" && (!init?.method || init.method === "GET")) {
      return Response.json([]);
    }
    if (url === "/api/artifacts") return Response.json([]);
    if (url === "/api/chat") {
      chatBodies.push(JSON.parse(String(init?.body || "{}")));
      return uiMessageStreamResponse("conversation-from-chat");
    }
    return new Response("not found", { status: 404 });
  };

  const rendered = await renderReact(<AppShell />);
  cleanup = rendered.cleanup;
  await wait();

  const textarea = rendered.container.querySelector("textarea");
  assert.ok(textarea);
  await input(textarea, "你是谁，你能做什么");
  await keyDown(textarea, "Enter");
  await wait(80);

  assert.equal(chatBodies[0]?.conversationId, null);
  assert.equal(window.localStorage.getItem("amazonchat.activeConversationId"), "conversation-from-chat");
  assert.equal(window.location.search, "?conversation=conversation-from-chat");
});
