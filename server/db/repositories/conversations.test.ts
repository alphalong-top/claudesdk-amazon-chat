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
