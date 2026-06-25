import { strict as assert } from "node:assert";
import { test } from "node:test";
import { conversationActionIcons, conversationActionLabels, deleteConversationLabel } from "./conversationActions";

test("deleteConversationLabel distinguishes physical artifact deletion", () => {
  assert.equal(deleteConversationLabel(false), "仅删除会话记录");
  assert.equal(deleteConversationLabel(true), "删除会话和报告文件");
});

test("conversation action labels use readable Chinese copy", () => {
  assert.deepEqual(conversationActionLabels, {
    rename: "重命名",
    archive: "归档",
    delete: "删除",
  });
});

test("conversation actions use familiar icon names", () => {
  assert.deepEqual(conversationActionIcons, {
    rename: "Pencil",
    archive: "Archive",
    delete: "Trash2",
  });
});
