import { strict as assert } from "node:assert";
import { test } from "node:test";
import { extractLastUserText, toUiMessages } from "./chat-route.js";

test("extractLastUserText reads the final user text from AI SDK messages", () => {
  const text = extractLastUserText({
    messages: [
      { id: "m1", role: "user", parts: [{ type: "text", text: "first" }] },
      { id: "m2", role: "assistant", parts: [{ type: "text", text: "answer" }] },
      { id: "m3", role: "user", parts: [{ type: "text", text: "/product-research helium tank US" }] },
    ],
  });

  assert.equal(text, "/product-research helium tank US");
});

test("extractLastUserText supports plain content fallback", () => {
  const text = extractLastUserText({
    messages: [
      { role: "user", content: "legacy content" },
    ],
  });

  assert.equal(text, "legacy content");
});

test("toUiMessages converts persisted messages to text parts", () => {
  const messages = toUiMessages([
    {
      id: "persisted-1",
      conversationId: "conversation-1",
      role: "user",
      content: "hello",
      metadata: {},
      createdAt: 1,
    },
  ]);

  assert.deepEqual(messages, [
    {
      id: "persisted-1",
      role: "user",
      parts: [{ type: "text", text: "hello" }],
    },
  ]);
});
