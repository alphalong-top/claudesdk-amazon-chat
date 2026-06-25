import { strict as assert } from "node:assert";
import { test } from "node:test";
import { deleteConversationLabel } from "./conversationActions";

test("deleteConversationLabel distinguishes physical artifact deletion", () => {
  assert.equal(deleteConversationLabel(false), "仅删除会话记录");
  assert.equal(deleteConversationLabel(true), "删除会话和报告文件");
});
