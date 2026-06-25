import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { ArtifactFile, ArtifactSummary } from "../../api/reports";
import { artifactFolderLabel, artifactTitle, fileRoleSummary, formatArtifactTime } from "./artifactPresentation";

function summary(input: Partial<ArtifactSummary>): ArtifactSummary {
  return {
    id: "artifact-1",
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
  assert.equal(artifactTitle(summary({ title: "product_research_helium_tank_US_20260625_210000" })), "product research helium tank US");
  assert.equal(artifactTitle(summary({ title: "B000RHMWBQ-review-analysis-report" })), "B000RHMWBQ review analysis report");
});

test("artifactFolderLabel keeps the report family and folder visible", () => {
  assert.equal(
    artifactFolderLabel(summary({ rootDir: "product-research-reports", mainPath: "product-research-reports/run-a/report.md" })),
    "product-research-reports / run-a",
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

test("formatArtifactTime renders a short local timestamp", () => {
  assert.match(formatArtifactTime(summary({ updatedAt: new Date("2026-06-25T13:10:00Z").getTime() })), /^\d{2}\/\d{2} \d{2}:\d{2}$/);
});
