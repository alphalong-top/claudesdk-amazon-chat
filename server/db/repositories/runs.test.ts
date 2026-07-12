import { strict as assert } from "node:assert";
import crypto from "node:crypto";
import { test } from "node:test";
import { runMigrations } from "../migrate.js";
import { createConversation } from "./conversations.js";
import {
  createRun,
  createToolEvent,
  cancelRun,
  finishRun,
  finishRunIfRunning,
  finishToolEvent,
  getLatestRunForConversation,
  listToolEvents,
} from "./runs.js";

runMigrations();

test("run and tool events can be created and finished", () => {
  const conversation = createConversation({ title: "Run persistence" });
  const run = createRun({
    conversationId: conversation.id,
    provider: "codex",
    model: "gpt-5.6-terra",
    reasoningEffort: "xhigh",
  });

  assert.equal(run.status, "running");
  assert.equal(run.reasoningEffort, "xhigh");

  const event = createToolEvent({
    id: crypto.randomUUID(),
    conversationId: conversation.id,
    runId: run.id,
    name: "sorftime.category_report",
    kind: "mcp",
    status: "running",
    summary: "调用 Sorftime：category_report",
    inputPreview: { categoryName: "helium tank", key: "[REDACTED]" },
    startedAt: Date.now(),
  });

  assert.equal(event.status, "running");
  assert.deepEqual(event.inputPreview, { categoryName: "helium tank", key: "[REDACTED]" });

  finishToolEvent(event.id, { status: "done", outputPreview: "ok" });
  const events = listToolEvents(run.id);
  assert.equal(events.length, 1);
  assert.equal(events[0].status, "done");
  assert.equal(events[0].outputPreview, "ok");

  const finished = finishRun(run.id, { status: "completed" });
  assert.equal(finished.status, "completed");
  assert.ok(finished.finishedAt);
});

test("latest run can be restored for a conversation after refresh", () => {
  const conversation = createConversation({ title: "Run restoration" });
  const older = createRun({
    conversationId: conversation.id,
    provider: "codex",
    model: "gpt-5.4",
  });
  finishRun(older.id, { status: "completed" });
  const latest = createRun({
    conversationId: conversation.id,
    provider: "workflow",
    model: "keyword-research",
  });

  assert.equal(getLatestRunForConversation(conversation.id)?.id, latest.id);
  assert.equal(getLatestRunForConversation("missing-conversation"), null);
});

test("running run can be cancelled and running tool events are closed", () => {
  const conversation = createConversation({ title: "Run cancellation" });
  const run = createRun({
    conversationId: conversation.id,
    provider: "workflow",
    model: "keyword-research",
  });
  createToolEvent({
    id: crypto.randomUUID(),
    conversationId: conversation.id,
    runId: run.id,
    name: "keyword-research.collect",
    kind: "system",
    status: "running",
    summary: "采集关键词数据",
    startedAt: Date.now(),
  });

  const cancelled = cancelRun(run.id, "用户已停止本次运行。");

  assert.equal(cancelled?.status, "cancelled");
  assert.equal(cancelled?.errorMessage, "用户已停止本次运行。");
  assert.equal(listToolEvents(run.id)[0]?.status, "failed");
});

test("cancelled run cannot be overwritten by a late finish", () => {
  const conversation = createConversation({ title: "Late finish after cancellation" });
  const run = createRun({
    conversationId: conversation.id,
    provider: "codex",
    model: "gpt-5.5",
  });

  cancelRun(run.id, "用户已停止本次运行。");
  const lateFinish = finishRunIfRunning(run.id, {
    status: "completed",
  });

  assert.equal(lateFinish.status, "cancelled");
  assert.equal(lateFinish.errorMessage, "用户已停止本次运行。");
});
