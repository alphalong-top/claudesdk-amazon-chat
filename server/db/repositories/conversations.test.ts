import { strict as assert } from "node:assert";
import { test } from "node:test";
import { runMigrations } from "../migrate.js";
import {
  appendMessage,
  archiveConversation,
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
  renameConversation,
  upsertMessage,
} from "./conversations.js";

runMigrations();

test("conversation can be created, restored, renamed, archived, and deleted", () => {
  const created = createConversation({ title: "Helium tanks" });
  appendMessage({ conversationId: created.id, role: "user", content: "/product-research helium US" });
  appendMessage({ conversationId: created.id, role: "assistant", content: "已开始分析。" });

  const detail = getConversation(created.id);
  assert.equal(detail?.messages.length, 2);

  const renamed = renameConversation(created.id, "Helium tank research");
  assert.equal(renamed.title, "Helium tank research");

  archiveConversation(created.id);
  assert.equal(listConversations().some((item) => item.id === created.id), false);
  assert.equal(listConversations({ includeArchived: true }).some((item) => item.id === created.id), true);

  deleteConversation(created.id);
  assert.equal(getConversation(created.id), null);
});

test("assistant message can be incrementally upserted for one run", () => {
  const created = createConversation({ title: "Durable assistant stream" });
  appendMessage({ conversationId: created.id, role: "user", content: "/product-research balloons US" });

  const first = upsertMessage({
    id: "assistant-stream-1",
    conversationId: created.id,
    role: "assistant",
    content: "正在分析。",
    metadata: { runId: "run-stream-1" },
  });
  const second = upsertMessage({
    id: "assistant-stream-1",
    conversationId: created.id,
    role: "assistant",
    content: "正在分析。\n\n已经找到报告。",
    metadata: { runId: "run-stream-1" },
  });

  assert.equal(second.id, first.id);

  const detail = getConversation(created.id);
  assert.equal(detail?.messages.length, 2);
  assert.equal(detail?.messages[1]?.role, "assistant");
  assert.equal(detail?.messages[1]?.content, "正在分析。\n\n已经找到报告。");
  assert.equal(detail?.messages[1]?.metadata.runId, "run-stream-1");
});

test("message upsert rejects ids that belong to another conversation", () => {
  const firstConversation = createConversation({ title: "First stream" });
  const secondConversation = createConversation({ title: "Second stream" });

  upsertMessage({
    id: "assistant-stream-conflict",
    conversationId: firstConversation.id,
    role: "assistant",
    content: "first",
    metadata: { runId: "run-one" },
  });

  assert.throws(
    () =>
      upsertMessage({
        id: "assistant-stream-conflict",
        conversationId: secondConversation.id,
        role: "assistant",
        content: "second",
        metadata: { runId: "run-two" },
      }),
    /different conversation/,
  );

  const firstDetail = getConversation(firstConversation.id);
  const secondDetail = getConversation(secondConversation.id);
  assert.equal(firstDetail?.messages[0]?.content, "first");
  assert.equal(secondDetail?.messages.length, 0);
});
