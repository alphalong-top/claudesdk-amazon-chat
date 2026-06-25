import { strict as assert } from "node:assert";
import { test } from "node:test";
import { formatToolEventSummary, toolEventTone } from "./formatToolEvent";

test("formatToolEventSummary keeps MCP and Bash events readable", () => {
  assert.equal(formatToolEventSummary({ kind: "mcp", name: "sorftime.category_report" }), "调用 Sorftime：category_report");
  assert.equal(formatToolEventSummary({ kind: "bash", name: "Bash" }), "执行命令");
});

test("toolEventTone maps failed events to danger tone", () => {
  assert.equal(toolEventTone("failed"), "danger");
  assert.equal(toolEventTone("running"), "active");
  assert.equal(toolEventTone("done"), "muted");
});
