import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildCodexThreadOptions, CodexEventNormalizer, isCodexRecoverableTransportNotice } from "./codex-agent.js";
import type { ThreadEvent } from "@openai/codex-sdk";

type CodexErrorEvent = Extract<ThreadEvent, { type: "error" }>;

test("Codex thread options preserve the selected model and reasoning effort", () => {
  const options = buildCodexThreadOptions({
    provider: "codex",
    model: "gpt-5.6-sol",
    reasoningEffort: "high",
  }, "/tmp/amazonchat-agent");

  assert.equal(options.model, "gpt-5.6-sol");
  assert.equal(options.modelReasoningEffort, "high");
  assert.equal(options.workingDirectory, "/tmp/amazonchat-agent");
});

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

test("Codex reconnect notices are not terminal errors", () => {
  const normalizer = new CodexEventNormalizer();
  const event: CodexErrorEvent = {
    type: "error",
    message: "Reconnecting... 2/5 (stream disconnected before completion: websocket closed by server before response.completed)",
  };

  assert.equal(isCodexRecoverableTransportNotice(event.message), true);
  assert.deepEqual(normalizer.normalizeEvent(event), []);
});

test("Codex final reconnect and HTTPS fallback notices are not terminal errors", () => {
  const normalizer = new CodexEventNormalizer();
  const finalReconnect: CodexErrorEvent = {
    type: "error",
    message: "Reconnecting... 5/5 (stream disconnected before completion: websocket closed by server before response.completed)",
  };
  const fallback: CodexErrorEvent = {
    type: "error",
    message: "Falling back from WebSockets to HTTPS transport. stream disconnected before completion: websocket closed by server before response.completed",
  };

  assert.equal(isCodexRecoverableTransportNotice(finalReconnect.message), true);
  assert.equal(isCodexRecoverableTransportNotice(fallback.message), true);
  assert.deepEqual(normalizer.normalizeEvent(finalReconnect), []);
  assert.deepEqual(normalizer.normalizeEvent(fallback), []);
});
