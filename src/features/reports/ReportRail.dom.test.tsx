import { strict as assert } from "node:assert";
import { afterEach, beforeEach, test } from "node:test";
import React from "react";
import { click, renderReact, setupDom } from "../../test/domTestUtils";
import type { ArtifactSummary } from "../../api/reports";
import type { RunStatusData } from "../../types/workbench";
import { ReportRail } from "./ReportRail";

let cleanup: (() => void) | null = null;

beforeEach(() => {
  setupDom();
});

afterEach(() => {
  cleanup?.();
  cleanup = null;
});

function artifact(input: Partial<ArtifactSummary>): ArtifactSummary {
  return {
    id: input.id || "artifact-1",
    conversationId: input.conversationId ?? null,
    runId: input.runId ?? null,
    type: "report",
    reportKind: input.reportKind ?? "product-research",
    title: input.title || "helium_tank_for_balloons_US_20260626_192530",
    rootDir: input.rootDir || "product-research-reports",
    mainPath: input.mainPath || "product-research-reports/helium_tank_for_balloons_US_20260626_192530/report.md",
    metadata: input.metadata || { folder: "product-research-reports/helium_tank_for_balloons_US_20260626_192530" },
    createdAt: input.createdAt || Date.parse("2026-06-26T11:25:30Z"),
    updatedAt: input.updatedAt || Date.parse("2026-06-26T11:25:30Z"),
  };
}

function runStatus(input: Partial<RunStatusData>): RunStatusData {
  return {
    runId: input.runId || "run-1",
    status: input.status || "running",
    provider: input.provider || "codex",
    model: input.model || "gpt-5.5",
    durationMs: input.durationMs,
    error: input.error,
  };
}

test("report rail opens the report matched to the loaded conversation", async () => {
  const opened: string[] = [];
  const matched = artifact({ id: "matched" });
  const latest = artifact({
    id: "latest",
    title: "newer_keyword_US_20260627_090000",
    mainPath: "product-research-reports/newer_keyword_US_20260627_090000/report.md",
    metadata: { folder: "product-research-reports/newer_keyword_US_20260627_090000" },
  });

  const rendered = await renderReact(
    <ReportRail
      files={[latest, matched]}
      current={{ artifact: matched, matched: true, reason: "conversation" }}
      runStatus={null}
      onOpen={(path) => opened.push(path)}
      onRefresh={() => undefined}
      refreshStatus="idle"
    />,
  );
  cleanup = rendered.cleanup;

  const direct = rendered.container.querySelector(".current-report-card");
  assert.ok(direct);
  assert.match(direct.textContent || "", /打开本次会话报告/);
  assert.match(direct.textContent || "", /根据当前\/历史会话内容自动匹配/);

  await click(direct);
  assert.deepEqual(opened, [matched.mainPath]);
});

test("report rail does not present the newest unrelated artifact as the current conversation report", async () => {
  const opened: string[] = [];
  const latest = artifact({
    id: "latest",
    title: "garden_hose_US_20260627_090000",
    mainPath: "product-research-reports/garden_hose_US_20260627_090000/report.md",
    metadata: { folder: "product-research-reports/garden_hose_US_20260627_090000" },
  });

  const rendered = await renderReact(
    <ReportRail
      files={[latest]}
      current={{ artifact: latest, matched: false, reason: "latest" }}
      runStatus={runStatus({ status: "running" })}
      onOpen={(path) => opened.push(path)}
      onRefresh={() => undefined}
      refreshStatus="idle"
    />,
  );
  cleanup = rendered.cleanup;

  const direct = rendered.container.querySelector(".current-report-card");
  assert.ok(direct);
  assert.match(direct.textContent || "", /本次调研运行中/);
  assert.doesNotMatch(direct.textContent || "", /打开最新报告/);

  await click(direct);
  assert.deepEqual(opened, []);
});

test("report rail labels the recent report list as not necessarily from the current conversation", async () => {
  const latest = artifact({ id: "latest" });

  const rendered = await renderReact(
    <ReportRail
      files={[latest]}
      current={{ artifact: latest, matched: false, reason: "latest" }}
      runStatus={runStatus({ status: "completed" })}
      onOpen={() => undefined}
      onRefresh={() => undefined}
      refreshStatus="idle"
    />,
  );
  cleanup = rendered.cleanup;

  assert.match(rendered.container.textContent || "", /本次会话报告尚未匹配/);
  assert.match(rendered.container.textContent || "", /最近报告（非本次兜底）/);
});

test("report rail shows artifact refresh state after a run completes", async () => {
  const rendered = await renderReact(
    <ReportRail
      files={[]}
      current={{ artifact: null, matched: false, reason: "empty" }}
      runStatus={runStatus({ status: "completed" })}
      onOpen={() => undefined}
      onRefresh={() => undefined}
      refreshStatus="refreshing"
    />,
  );
  cleanup = rendered.cleanup;

  assert.match(rendered.container.textContent || "", /同步中/);
  assert.equal(rendered.container.querySelector(".report-refresh-indicator.is-refreshing") !== null, true);
});
