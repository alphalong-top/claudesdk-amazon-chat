import { strict as assert } from "node:assert";
import { test } from "node:test";
import { selectCurrentReport } from "./currentReport";
import type { ArtifactSummary } from "../../api/reports";
import type { WorkbenchMessage } from "../../types/workbench";

function artifact(input: Partial<ArtifactSummary>): ArtifactSummary {
  return {
    id: input.id || "artifact-1",
    conversationId: input.conversationId ?? null,
    runId: input.runId ?? null,
    type: "report",
    reportKind: input.reportKind ?? "product-research",
    title: input.title || "helium_tank_for_balloons_US_20260626",
    rootDir: input.rootDir || "product-research-reports",
    mainPath: input.mainPath || "product-research-reports/helium_tank_for_balloons_US_20260626/report.md",
    metadata: input.metadata || { folder: "product-research-reports/helium_tank_for_balloons_US_20260626" },
    createdAt: input.createdAt || 1000,
    updatedAt: input.updatedAt || 1000,
  };
}

function assistant(text: string): WorkbenchMessage {
  return {
    id: `assistant-${text.length}`,
    role: "assistant",
    parts: [{ type: "text", text }],
  };
}

function user(text: string): WorkbenchMessage {
  return {
    id: `user-${text.length}`,
    role: "user",
    parts: [{ type: "text", text }],
  };
}

test("selectCurrentReport prefers artifact paths mentioned in the current conversation", () => {
  const latest = artifact({
    id: "latest",
    title: "balloons_US_20260627",
    mainPath: "category-reports/balloons_US_20260627/report.md",
    rootDir: "category-reports",
    reportKind: "category-selection",
    metadata: { folder: "category-reports/balloons_US_20260627" },
    updatedAt: 3000,
  });
  const current = artifact({ id: "current", updatedAt: 2000 });

  const selected = selectCurrentReport([
    user('/product-research "helium tank for balloons" US'),
    assistant("报告已生成：product-research-reports/helium_tank_for_balloons_US_20260626/report.md"),
  ], [latest, current]);

  assert.equal(selected.artifact?.id, "current");
  assert.deepEqual(selected.artifacts.map((item) => item.id), ["current"]);
  assert.equal(selected.matched, true);
  assert.equal(selected.reason, "conversation");
});

test("selectCurrentReport falls back to the newest report when no conversation match exists", () => {
  const older = artifact({ id: "older", updatedAt: 1000 });
  const newer = artifact({
    id: "newer",
    title: "garden_hose_US_20260627",
    mainPath: "product-research-reports/garden_hose_US_20260627/report.md",
    metadata: { folder: "product-research-reports/garden_hose_US_20260627" },
    updatedAt: 5000,
  });

  const selected = selectCurrentReport([user("你好")], [older, newer]);

  assert.equal(selected.artifact?.id, "newer");
  assert.deepEqual(selected.artifacts, []);
  assert.equal(selected.matched, false);
  assert.equal(selected.reason, "latest");
});

test("selectCurrentReport does not mark title-token matches as current conversation reports", () => {
  const previous = artifact({
    id: "previous-conversation-report",
    title: "helium_tank_for_balloons_US_20260626_101000",
    mainPath: "product-research-reports/helium_tank_for_balloons_US_20260626_101000/report.md",
    metadata: { folder: "product-research-reports/helium_tank_for_balloons_US_20260626_101000" },
    updatedAt: 5000,
  });

  const selected = selectCurrentReport([
    user('/product-research "helium tank for balloons" US'),
  ], [previous], {
    conversationId: "new-conversation",
  });

  assert.equal(selected.artifact?.id, "previous-conversation-report");
  assert.deepEqual(selected.artifacts, []);
  assert.equal(selected.matched, false);
  assert.equal(selected.reason, "latest");
});

test("selectCurrentReport uses workflow run date before database update time for latest fallback", () => {
  const updatedLaterButOlderRun = artifact({
    id: "older-run",
    title: "helium_tank_for_balloons_US_20260625",
    mainPath: "category-reports/helium_tank_for_balloons_US_20260625/report.md",
    rootDir: "category-reports",
    reportKind: "category-selection",
    metadata: { folder: "category-reports/helium_tank_for_balloons_US_20260625" },
    updatedAt: Date.parse("2026-06-26T12:10:00Z"),
  });
  const updatedEarlierButNewerRun = artifact({
    id: "newer-run",
    title: "helium_tank_for_balloons_at_home_US_20260626",
    mainPath: "product-research-reports/helium_tank_for_balloons_at_home_US_20260626/report.md",
    metadata: { folder: "product-research-reports/helium_tank_for_balloons_at_home_US_20260626" },
    updatedAt: Date.parse("2026-06-26T12:09:00Z"),
  });

  const selected = selectCurrentReport([user("你好")], [updatedLaterButOlderRun, updatedEarlierButNewerRun]);

  assert.equal(selected.artifact?.id, "newer-run");
  assert.equal(selected.matched, false);
  assert.equal(selected.reason, "latest");
});

test("selectCurrentReport prefers artifacts bound to the active run", () => {
  const latest = artifact({
    id: "latest",
    title: "garden_hose_US_20260627_090000",
    mainPath: "product-research-reports/garden_hose_US_20260627_090000/report.md",
    metadata: { folder: "product-research-reports/garden_hose_US_20260627_090000" },
    updatedAt: 5000,
  });
  const current = artifact({
    id: "current-run",
    runId: "run-123",
    updatedAt: 2000,
  });

  const selected = selectCurrentReport([user("你好")], [latest, current], {
    conversationId: "conversation-1",
    runId: "run-123",
  });

  assert.equal(selected.artifact?.id, "current-run");
  assert.deepEqual(selected.artifacts.map((item) => item.id), ["current-run"]);
  assert.equal(selected.matched, true);
  assert.equal(selected.reason, "conversation");
});

test("selectCurrentReport prefers artifacts bound to the active conversation", () => {
  const latest = artifact({
    id: "latest",
    title: "garden_hose_US_20260627_090000",
    mainPath: "product-research-reports/garden_hose_US_20260627_090000/report.md",
    metadata: { folder: "product-research-reports/garden_hose_US_20260627_090000" },
    updatedAt: 5000,
  });
  const current = artifact({
    id: "current-conversation",
    conversationId: "conversation-1",
    updatedAt: 2000,
  });

  const selected = selectCurrentReport([user("你好")], [latest, current], {
    conversationId: "conversation-1",
  });

  assert.equal(selected.artifact?.id, "current-conversation");
  assert.deepEqual(selected.artifacts.map((item) => item.id), ["current-conversation"]);
  assert.equal(selected.matched, true);
  assert.equal(selected.reason, "conversation");
});

test("selectCurrentReport returns every artifact bound to the active conversation", () => {
  const older = artifact({
    id: "older-conversation-report",
    conversationId: "conversation-1",
    title: "helium_tank_for_balloons_US_20260626_101000",
    mainPath: "product-research-reports/helium_tank_for_balloons_US_20260626_101000/report.md",
    metadata: { folder: "product-research-reports/helium_tank_for_balloons_US_20260626_101000" },
  });
  const newer = artifact({
    id: "newer-conversation-report",
    conversationId: "conversation-1",
    title: "balloons_US_20260626_111000",
    mainPath: "category-reports/balloons_US_20260626_111000/report.md",
    rootDir: "category-reports",
    reportKind: "category-selection",
    metadata: { folder: "category-reports/balloons_US_20260626_111000" },
  });
  const unrelated = artifact({
    id: "unrelated",
    conversationId: "conversation-2",
    title: "garden_hose_US_20260627_090000",
    mainPath: "product-research-reports/garden_hose_US_20260627_090000/report.md",
    metadata: { folder: "product-research-reports/garden_hose_US_20260627_090000" },
  });

  const selected = selectCurrentReport([user("你好")], [older, unrelated, newer], {
    conversationId: "conversation-1",
  });

  assert.equal(selected.artifact?.id, "newer-conversation-report");
  assert.deepEqual(selected.artifacts.map((item) => item.id), ["newer-conversation-report", "older-conversation-report"]);
  assert.equal(selected.matched, true);
  assert.equal(selected.reason, "conversation");
});
