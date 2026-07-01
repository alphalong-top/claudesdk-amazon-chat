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

function pendingUiMessageStreamResponse(conversationId: string) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "start", messageId: "assistant-1" })}\n\n`));
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "text-start", id: "text-1" })}\n\n`));
      controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "text-delta", id: "text-1", delta: "正在分析。" })}\n\n`));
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

test("initial load restores running run status and tool events", async () => {
  setupDom("http://localhost/?conversation=running-conversation");
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url === "/api/conversations") return Response.json([conversationListItem("running-conversation", "Running 会话")]);
    if (url === "/api/artifacts") return Response.json([]);
    if (url === "/api/conversations/running-conversation") {
      return Response.json({
        ...conversationListItem("running-conversation", "Running 会话"),
        messages: [
          { id: "user-1", conversationId: "running-conversation", role: "user", content: "/keyword-research B001IV3PR0 US", metadata: {}, createdAt: Date.parse("2026-06-26T10:01:00Z") },
          { id: "assistant-1", conversationId: "running-conversation", role: "assistant", content: "正在采集关键词数据。", metadata: { runId: "run-1" }, createdAt: Date.parse("2026-06-26T10:02:00Z") },
        ],
        latestRun: {
          id: "run-1",
          conversationId: "running-conversation",
          provider: "workflow",
          model: "keyword-research",
          status: "running",
          startedAt: Date.parse("2026-06-26T10:02:00Z"),
          finishedAt: null,
          errorMessage: null,
        },
        toolEvents: [
          {
            id: "tool-1",
            conversationId: "running-conversation",
            runId: "run-1",
            kind: "bash",
            name: "keyword-research",
            status: "running",
            summary: "执行关键词调研工作流",
            inputPreview: { asin: "B001IV3PR0", site: "US" },
            startedAt: Date.parse("2026-06-26T10:02:00Z"),
          },
        ],
      });
    }
    return new Response("not found", { status: 404 });
  };

  const rendered = await renderReact(<AppShell />);
  cleanup = rendered.cleanup;
  await wait(80);

  assert.equal(rendered.container.textContent?.includes("正在采集关键词数据。"), true);
  assert.equal(rendered.container.textContent?.includes("运行中"), true);
  assert.equal(rendered.container.textContent?.includes("执行关键词调研工作流"), true);
});

test("restored running conversation can cancel the active run", async () => {
  setupDom("http://localhost/?conversation=running-cancel-conversation");
  let cancelCalls = 0;
  let cancelled = false;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url === "/api/conversations") return Response.json([conversationListItem("running-cancel-conversation", "Running Cancel 会话")]);
    if (url === "/api/artifacts") return Response.json([]);
    if (url === "/api/runs/run-cancel/cancel" && init?.method === "POST") {
      cancelCalls += 1;
      cancelled = true;
      return Response.json({
        signalled: true,
        run: {
          id: "run-cancel",
          conversationId: "running-cancel-conversation",
          provider: "workflow",
          model: "keyword-research",
          status: "cancelled",
          startedAt: Date.parse("2026-06-26T10:02:00Z"),
          finishedAt: Date.parse("2026-06-26T10:02:30Z"),
          errorMessage: "用户已停止本次运行。",
        },
      });
    }
    if (url === "/api/conversations/running-cancel-conversation") {
      return Response.json({
        ...conversationListItem("running-cancel-conversation", "Running Cancel 会话"),
        messages: [
          { id: "user-1", conversationId: "running-cancel-conversation", role: "user", content: "/keyword-research B001IV3PR0 US", metadata: {}, createdAt: Date.parse("2026-06-26T10:01:00Z") },
          { id: "assistant-1", conversationId: "running-cancel-conversation", role: "assistant", content: cancelled ? "用户已停止本次运行。" : "正在采集关键词数据。", metadata: { runId: "run-cancel" }, createdAt: Date.parse("2026-06-26T10:02:00Z") },
        ],
        latestRun: {
          id: "run-cancel",
          conversationId: "running-cancel-conversation",
          provider: "workflow",
          model: "keyword-research",
          status: cancelled ? "cancelled" : "running",
          startedAt: Date.parse("2026-06-26T10:02:00Z"),
          finishedAt: cancelled ? Date.parse("2026-06-26T10:02:30Z") : null,
          errorMessage: cancelled ? "用户已停止本次运行。" : null,
        },
        toolEvents: [],
      });
    }
    return new Response("not found", { status: 404 });
  };

  const rendered = await renderReact(<AppShell />);
  cleanup = rendered.cleanup;
  await wait(80);

  const stopButton = Array.from(rendered.container.querySelectorAll("button"))
    .find((button) => button.textContent === "停止");
  assert.ok(stopButton);
  await click(stopButton);
  await wait(80);

  assert.equal(cancelCalls, 1);
  assert.equal(rendered.container.textContent?.includes("cancelled"), true);
  assert.equal(rendered.container.textContent?.includes("用户已停止本次运行。"), true);
});

test("restored running conversation polls until terminal status", async () => {
  setupDom("http://localhost/?conversation=polling-conversation");
  let detailCalls = 0;
  let artifactCalls = 0;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url === "/api/conversations") return Response.json([conversationListItem("polling-conversation", "Polling 会话")]);
    if (url === "/api/artifacts") {
      artifactCalls += 1;
      return Response.json([]);
    }
    if (url === "/api/conversations/polling-conversation") {
      detailCalls += 1;
      const completed = detailCalls >= 2;
      return Response.json({
        ...conversationListItem("polling-conversation", "Polling 会话"),
        messages: [
          { id: "user-1", conversationId: "polling-conversation", role: "user", content: "/keyword-research B001IV3PR0 US", metadata: {}, createdAt: Date.parse("2026-06-26T10:01:00Z") },
          { id: "assistant-1", conversationId: "polling-conversation", role: "assistant", content: completed ? "关键词报告已生成。" : "正在采集关键词数据。", metadata: { runId: "run-1" }, createdAt: Date.parse("2026-06-26T10:02:00Z") },
        ],
        latestRun: {
          id: "run-1",
          conversationId: "polling-conversation",
          provider: "workflow",
          model: "keyword-research",
          status: completed ? "completed" : "running",
          startedAt: Date.parse("2026-06-26T10:02:00Z"),
          finishedAt: completed ? Date.parse("2026-06-26T10:03:00Z") : null,
          errorMessage: null,
        },
        toolEvents: [],
      });
    }
    return new Response("not found", { status: 404 });
  };

  const rendered = await renderReact(<AppShell />);
  cleanup = rendered.cleanup;
  await wait(1800);

  assert.equal(detailCalls >= 2, true);
  assert.equal(rendered.container.textContent?.includes("关键词报告已生成。"), true);
  assert.equal(rendered.container.textContent?.includes("completed"), true);
  assert.equal(artifactCalls >= 2, true);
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

test("first message refreshes sidebar before the stream finishes", async () => {
  let conversationListCalls = 0;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    if (url === "/api/conversations" && (!init?.method || init.method === "GET")) {
      conversationListCalls += 1;
      return Response.json(
        conversationListCalls <= 1
          ? []
          : [conversationListItem("conversation-from-stream", "/product-research balloons US")],
      );
    }
    if (url === "/api/artifacts") return Response.json([]);
    if (url === "/api/chat") {
      return pendingUiMessageStreamResponse("conversation-from-stream");
    }
    return new Response("not found", { status: 404 });
  };

  const rendered = await renderReact(<AppShell />);
  cleanup = rendered.cleanup;
  await wait();

  const textarea = rendered.container.querySelector("textarea");
  assert.ok(textarea);
  await input(textarea, "/product-research balloons US");
  await keyDown(textarea, "Enter");
  await wait(80);

  assert.equal(window.localStorage.getItem("amazonchat.activeConversationId"), "conversation-from-stream");
  const sidebarList = rendered.container.querySelector(".conversation-list");
  assert.ok(sidebarList);
  assert.equal(conversationListCalls >= 2, true);
  assert.equal(sidebarList.textContent?.includes("/product-research balloons US"), true);
});

test("conversation report action is only shown for conversations with artifacts", async () => {
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url === "/api/conversations") {
      return Response.json([
        conversationListItem("conversation-with-report", "Has report"),
        conversationListItem("conversation-without-report", "No report"),
      ]);
    }
    if (url === "/api/artifacts") {
      return Response.json([
        {
          id: "artifact-1",
          conversationId: "conversation-with-report",
          runId: "run-1",
          type: "report",
          reportKind: "product-research",
          title: "helium_tank_US_20260626_101000",
          rootDir: "product-research-reports",
          mainPath: "product-research-reports/helium_tank_US_20260626_101000/report.md",
          metadata: { folder: "product-research-reports/helium_tank_US_20260626_101000" },
          createdAt: Date.parse("2026-06-26T10:00:00Z"),
          updatedAt: Date.parse("2026-06-26T10:10:00Z"),
        },
      ]);
    }
    if (url === "/api/conversations/conversation-with-report") {
      return Response.json({ ...conversationListItem("conversation-with-report", "Has report"), messages: [] });
    }
    return new Response("not found", { status: 404 });
  };

  const rendered = await renderReact(<AppShell />);
  cleanup = rendered.cleanup;
  await wait();

  const reportActions = rendered.container.querySelectorAll<HTMLButtonElement>(".conversation-actions [aria-label='报告']");
  assert.equal(reportActions.length, 1);

  await click(reportActions[0]);
  await wait();

  assert.equal(window.location.search.includes("conversation=conversation-with-report"), true);
  assert.equal(window.location.search.includes("workspace=reports"), true);
  assert.equal(window.location.search.includes("open="), true);
});
