import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { ArtifactFile, ArtifactSummary } from "../../api/reports";
import {
  artifactFolderLabel,
  artifactKindDescription,
  artifactKindLabel,
  artifactRunDateLabel,
  artifactRunTimestamp,
  artifactTitle,
  compareArtifactsByRunTime,
  evidenceStatusLabel,
  fileDisplayName,
  filePurpose,
  fileRoleSummary,
  formatArtifactTime,
  artifactPackageSummary,
} from "./artifactPresentation";

function summary(input: Partial<ArtifactSummary>): ArtifactSummary {
  return {
    id: "artifact-1",
    conversationId: null,
    runId: null,
    type: "report",
    reportKind: "product-research",
    title: "product_research_helium_tank_US_20260625_210000",
    rootDir: "product-research-reports",
    mainPath: "product-research-reports/product_research_helium_tank_US_20260625_210000/report.md",
    metadata: {},
    createdAt: new Date("2026-06-25T13:00:00Z").getTime(),
    updatedAt: new Date("2026-06-25T13:10:00Z").getTime(),
    ...input,
  };
}

function file(role: ArtifactFile["role"]): ArtifactFile {
  return {
    id: `file-${role}`,
    artifactId: "artifact-1",
    path: `product-research-reports/run/${role}.json`,
    role,
    mediaType: "application/json",
    sizeBytes: 100,
    createdAt: Date.now(),
  };
}

test("artifactTitle cleans generated folder names into readable titles", () => {
  assert.equal(artifactTitle(summary({ title: "product_research_helium_tank_for_balloons_US_20260625_210000" })), "helium tank for balloons · US");
  assert.equal(artifactTitle(summary({ title: "category_selection_balloons_US_20260625" })), "balloons · US");
  assert.equal(artifactTitle(summary({ title: "helium_tank_for_balloons_US_20260625" })), "helium tank for balloons · US");
  assert.equal(artifactTitle(summary({ title: "B000RHMWBQ-review-analysis-report" })), "B000RHMWBQ review analysis report");
});

test("artifactPackageSummary describes a research package without exposing raw filenames", () => {
  assert.equal(
    artifactPackageSummary(summary({ title: "helium_tank_for_balloons_US_20260625", metadata: { fileCount: 11 } })),
    "产品深度调研 · 2026-06-25 · 11 个文件",
  );
});

test("artifactRunTimestamp reads the workflow date from report names and folders", () => {
  assert.equal(
    new Date(artifactRunTimestamp(summary({ title: "helium_tank_for_balloons_US_20260626_185900" })) || 0).toISOString(),
    "2026-06-26T18:59:00.000Z",
  );
  assert.equal(
    new Date(artifactRunTimestamp(summary({
      title: "helium tank",
      mainPath: "category-reports/helium_tank_for_balloons_US_20260625/report.md",
    })) || 0).toISOString(),
    "2026-06-25T00:00:00.000Z",
  );
});

test("artifactRunDateLabel includes minutes when the run folder has a timestamp", () => {
  assert.equal(
    artifactRunDateLabel(summary({ title: "helium_tank_for_balloons_US_20260626_192530" })),
    "2026-06-26 19:25",
  );
});

test("artifactRunDateLabel prefers the workflow date over artifact index refresh time", () => {
  assert.equal(
    artifactRunDateLabel(summary({
      title: "helium_tank_for_balloons_at_home_US_20260626",
      mainPath: "product-research-reports/helium_tank_for_balloons_at_home_US_20260626/report.md",
      updatedAt: Date.parse("2026-07-01T14:59:00Z"),
    })),
    "2026-06-26",
  );
});

test("compareArtifactsByRunTime orders report packages by workflow date before database update time", () => {
  const newerRunOlderDbUpdate = summary({
    id: "newer-run",
    title: "helium_tank_US_20260626",
    updatedAt: Date.parse("2026-06-25T10:00:00Z"),
  });
  const olderRunNewerDbUpdate = summary({
    id: "older-run",
    title: "helium_tank_US_20260625",
    updatedAt: Date.parse("2026-06-26T10:00:00Z"),
  });

  assert.deepEqual(
    [olderRunNewerDbUpdate, newerRunOlderDbUpdate].sort(compareArtifactsByRunTime).map((item) => item.id),
    ["newer-run", "older-run"],
  );
});

test("artifact presentation explains workflow kind instead of showing bare folders", () => {
  assert.equal(artifactKindLabel(summary({ reportKind: "product-research" })), "产品深度调研");
  assert.equal(artifactKindLabel(summary({ reportKind: "category-selection" })), "品类选品");
  assert.match(artifactKindDescription(summary({ reportKind: "product-research" })), /VOC/);
});

test("artifactFolderLabel keeps the report family and folder visible", () => {
  assert.equal(
    artifactFolderLabel(summary({ rootDir: "product-research-reports", mainPath: "product-research-reports/run-a/report.md" })),
    "产品深度调研 / run-a",
  );
});

test("fileRoleSummary counts files by user-facing role", () => {
  assert.deepEqual(fileRoleSummary([file("main"), file("dashboard"), file("data"), file("data"), file("evidence")]), {
    main: 1,
    dashboard: 1,
    data: 2,
    raw: 0,
    evidence: 1,
    attachment: 0,
  });
});

test("fileDisplayName and filePurpose describe files as a report package", () => {
  assert.equal(fileDisplayName({ ...file("main"), path: "product-research-reports/run/report.md", mediaType: "text/markdown" }), "主报告");
  assert.equal(fileDisplayName({ ...file("dashboard"), path: "product-research-reports/run/dashboard.html", mediaType: "text/html" }), "交互看板");
  assert.equal(fileDisplayName({ ...file("evidence"), path: "product-research-reports/run/evidence.json" }), "证据链索引");
  assert.match(filePurpose(file("raw")), /原始/);
});

test("evidenceStatusLabel distinguishes structured and legacy reports", () => {
  assert.equal(evidenceStatusLabel(3, true), "已接入 3 条源证据");
  assert.equal(evidenceStatusLabel(0, true), "旧报告或未生成 evidence.json");
  assert.equal(evidenceStatusLabel(0, false), "暂无源数据文件");
});

test("formatArtifactTime renders a short local timestamp", () => {
  assert.match(formatArtifactTime(summary({ updatedAt: new Date("2026-06-25T13:10:00Z").getTime() })), /^\d{2}\/\d{2} \d{2}:\d{2}$/);
});
