import { strict as assert } from "node:assert";
import { test } from "node:test";
import { CodexEventNormalizer } from "./codex-agent.js";
import type { ThreadEvent } from "@openai/codex-sdk";

function agentMessageEvent(type: "item.updated" | "item.completed", text: string): ThreadEvent {
  return {
    type,
    item: {
      id: "agent-message-1",
      type: "agent_message",
      text,
    },
  } as ThreadEvent;
}

test("Codex agent message updates stream only newly appended text", () => {
  const normalizer = new CodexEventNormalizer();

  assert.deepEqual(normalizer.normalizeEvent(agentMessageEvent("item.updated", "第一段")), [
    { type: "assistant", content: "第一段", contentMode: "full" },
  ]);
  assert.deepEqual(normalizer.normalizeEvent(agentMessageEvent("item.updated", "第一段继续")), [
    { type: "assistant", content: "继续", contentMode: "delta" },
  ]);
  assert.deepEqual(normalizer.normalizeEvent(agentMessageEvent("item.completed", "第一段继续")), []);
  assert.deepEqual(normalizer.normalizeEvent(agentMessageEvent("item.completed", "第一段继续完成。")), [
    { type: "assistant", content: "完成。", contentMode: "delta" },
  ]);
});
