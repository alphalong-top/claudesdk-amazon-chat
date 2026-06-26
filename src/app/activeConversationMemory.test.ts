import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  chooseConversationToRestore,
  clearActiveConversationId,
  readActiveConversationId,
  writeActiveConversationId,
} from "./activeConversationMemory";
import type { ConversationListItem } from "../api/conversations";

function conversation(id: string, updatedAt: number): ConversationListItem {
  return {
    id,
    title: id,
    status: "active",
    createdAt: updatedAt,
    updatedAt,
  };
}

function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
}

test("active conversation memory reads, writes, and clears safely", () => {
  const storage = memoryStorage();

  assert.equal(readActiveConversationId(storage), null);
  writeActiveConversationId("conversation-1", storage);
  assert.equal(readActiveConversationId(storage), "conversation-1");
  clearActiveConversationId(storage);
  assert.equal(readActiveConversationId(storage), null);
});

test("chooseConversationToRestore prefers current, then remembered, otherwise keeps a blank draft", () => {
  const conversations = [conversation("newest", 3), conversation("remembered", 2), conversation("oldest", 1)];

  assert.equal(chooseConversationToRestore(conversations, "remembered", "newest"), "newest");
  assert.equal(chooseConversationToRestore(conversations, "remembered", null), "remembered");
  assert.equal(chooseConversationToRestore(conversations, "missing", null), null);
  assert.equal(chooseConversationToRestore([], "remembered", null), null);
});
