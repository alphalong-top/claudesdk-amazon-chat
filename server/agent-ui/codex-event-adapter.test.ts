import { strict as assert } from "node:assert";
import { test } from "node:test";
import { agentToolMessageToData, summarizeToolEvent, toToolKind } from "./codex-event-adapter.js";

test("tool kind maps Bash and MCP names", () => {
  assert.equal(toToolKind("Bash"), "bash");
  assert.equal(toToolKind("sorftime.category_search_from_product_name"), "mcp");
  assert.equal(toToolKind("WebSearch"), "web");
  assert.equal(toToolKind("FileChange"), "file");
});

test("tool summaries hide raw JSON by default", () => {
  assert.equal(
    summarizeToolEvent("sorftime.category_search_from_product_name", { productName: "helium tank", amzSite: "US" }),
    "调用 Sorftime：category_search_from_product_name",
  );
  assert.equal(
    summarizeToolEvent("Bash", { command: "/usr/bin/zsh -lc 'ls -la category-reports'" }),
    "执行命令：ls -la category-reports",
  );
});

test("synthetic provider metadata tool messages are suppressed", () => {
  const data = agentToolMessageToData("run-1", {
    type: "tool_use",
    toolName: "Codex",
    toolInput: { provider: "codex", model: "gpt-5.4" },
  });

  assert.equal(data, null);
});
