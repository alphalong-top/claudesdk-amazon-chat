import { strict as assert } from "node:assert";
import { afterEach, beforeEach, test } from "node:test";
import React from "react";
import { click, renderReact, setupDom } from "../../test/domTestUtils";
import type { RunStatusData, ToolEventData } from "../../types/workbench";
import { ToolTimeline } from "./ToolTimeline";

let cleanup: (() => void) | null = null;

beforeEach(() => {
  setupDom();
});

afterEach(() => {
  cleanup?.();
  cleanup = null;
});

function runStatus(input: Partial<RunStatusData> = {}): RunStatusData {
  return {
    runId: input.runId || "run-1",
    status: input.status || "running",
    provider: input.provider || "codex",
    model: input.model || "gpt-5.5",
    durationMs: input.durationMs,
    error: input.error,
  };
}

function toolEvent(input: Partial<ToolEventData> = {}): ToolEventData {
  return {
    id: input.id || "event-1",
    runId: input.runId || "run-1",
    kind: input.kind || "mcp",
    name: input.name || "sorftime.keyword_extends",
    status: input.status || "done",
    summary: input.summary || "获取关键词延伸词",
    inputPreview: input.inputPreview,
    outputPreview: input.outputPreview,
    startedAt: input.startedAt || 1,
    finishedAt: input.finishedAt,
  };
}

test("run timeline defaults to a collapsed compact header", async () => {
  const rendered = await renderReact(
    <ToolTimeline
      runStatus={runStatus({ status: "completed", durationMs: 4200 })}
      events={[toolEvent()]}
    />,
  );
  cleanup = rendered.cleanup;

  const toggle = rendered.container.querySelector<HTMLButtonElement>(".timeline-toggle");
  assert.ok(toggle);
  assert.equal(toggle.getAttribute("aria-expanded"), "false");
  assert.match(toggle.textContent || "", /运行时间线/);
  assert.match(toggle.textContent || "", /1 个事件/);
  assert.match(toggle.textContent || "", /completed/);
  assert.equal(rendered.container.querySelector(".timeline-list"), null);
  assert.equal(rendered.container.textContent?.includes("获取关键词延伸词"), false);
});

test("run timeline expands to show summary and tool events", async () => {
  const rendered = await renderReact(
    <ToolTimeline
      runStatus={runStatus({ status: "completed", durationMs: 4200 })}
      events={[toolEvent()]}
    />,
  );
  cleanup = rendered.cleanup;

  const toggle = rendered.container.querySelector<HTMLButtonElement>(".timeline-toggle");
  assert.ok(toggle);
  await click(toggle);

  assert.equal(toggle.getAttribute("aria-expanded"), "true");
  assert.equal(rendered.container.querySelector(".timeline-list") !== null, true);
  assert.equal(rendered.container.textContent?.includes("codex"), true);
  assert.equal(rendered.container.textContent?.includes("gpt-5.5"), true);
  assert.equal(rendered.container.textContent?.includes("4s"), true);
  assert.equal(rendered.container.textContent?.includes("获取关键词延伸词"), true);
});

test("failed run remains visible when collapsed and reveals detail after expand", async () => {
  const rendered = await renderReact(
    <ToolTimeline
      runStatus={runStatus({ status: "failed", error: "Sorftime authentication failed" })}
      events={[toolEvent({ status: "failed" })]}
    />,
  );
  cleanup = rendered.cleanup;

  const timeline = rendered.container.querySelector(".tool-timeline");
  const toggle = rendered.container.querySelector<HTMLButtonElement>(".timeline-toggle");
  assert.ok(timeline);
  assert.ok(toggle);
  assert.equal(timeline.classList.contains("status-failed"), true);
  assert.match(toggle.textContent || "", /failed/);
  assert.equal(rendered.container.textContent?.includes("Sorftime authentication failed"), false);

  await click(toggle);

  assert.equal(rendered.container.textContent?.includes("失败原因"), true);
  assert.equal(rendered.container.textContent?.includes("Sorftime authentication failed"), true);
});
