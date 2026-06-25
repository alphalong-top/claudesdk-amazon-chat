import { strict as assert } from "node:assert";
import crypto from "node:crypto";
import { test } from "node:test";
import { runMigrations } from "../migrate.js";
import { createConversation } from "./conversations.js";
import {
  createRun,
  createToolEvent,
  finishRun,
  finishToolEvent,
  listToolEvents,
} from "./runs.js";

runMigrations();

test("run and tool events can be created and finished", () => {
  const conversation = createConversation({ title: "Run persistence" });
  const run = createRun({
    conversationId: conversation.id,
    provider: "codex",
    model: "gpt-5.4",
  });

  assert.equal(run.status, "running");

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
