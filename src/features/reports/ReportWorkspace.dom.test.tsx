import { strict as assert } from "node:assert";
import { afterEach, beforeEach, test } from "node:test";
import React from "react";
import { ReportWorkspace } from "./ReportWorkspace";
import { click, renderReact, setupDom } from "../../test/domTestUtils";

let cleanup: (() => void) | null = null;

const artifact = {
  id: "artifact-1",
  type: "report",
  reportKind: "product-research",
  title: "helium_tank_for_balloons_US_20260625",
  rootDir: "product-research-reports",
  mainPath: "product-research-reports/helium_tank_for_balloons_US_20260625/report.md",
  metadata: { folder: "product-research-reports/helium_tank_for_balloons_US_20260625", fileCount: 3 },
  createdAt: Date.parse("2026-06-25T10:00:00Z"),
  updatedAt: Date.parse("2026-06-25T10:10:00Z"),
};

const files = [
  {
    id: "file-report",
    artifactId: artifact.id,
    path: artifact.mainPath,
    role: "main",
    mediaType: "text/markdown",
    sizeBytes: 120,
    createdAt: artifact.createdAt,
  },
  {
    id: "file-dashboard",
    artifactId: artifact.id,
    path: "product-research-reports/helium_tank_for_balloons_US_20260625/dashboard.html",
    role: "dashboard",
    mediaType: "text/html",
    sizeBytes: 200,
    createdAt: artifact.createdAt,
  },
  {
    id: "file-data",
    artifactId: artifact.id,
    path: "product-research-reports/helium_tank_for_balloons_US_20260625/data.json",
    role: "data",
    mediaType: "application/json",
    sizeBytes: 120,
    createdAt: artifact.createdAt,
  },
  {
    id: "file-raw-reviews",
    artifactId: artifact.id,
    path: "product-research-reports/helium_tank_for_balloons_US_20260625/raw/competitor_reviews.json",
    role: "raw",
    mediaType: "application/json",
    sizeBytes: 240,
    createdAt: artifact.createdAt,
  },
  {
    id: "file-raw-top100",
    artifactId: artifact.id,
    path: "product-research-reports/helium_tank_for_balloons_US_20260625/raw/top100.json",
    role: "raw",
    mediaType: "application/json",
    sizeBytes: 240,
    createdAt: artifact.createdAt,
  },
] as const;

beforeEach(() => {
  setupDom();
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url === "/api/artifacts") {
      return Response.json([artifact]);
    }
    if (url === "/api/artifacts/artifact-1") {
      return Response.json({
        artifact,
        files,
        evidence: [
          {
            id: "evidence-1",
            artifactId: artifact.id,
            claimId: "market-top100-sales",
            claimText: "Top100 月销量为 12000",
            claimKind: "source_data",
            sourceFilePath: "data.json",
            jsonPath: "$.market.sales",
            rowSelector: {},
            quote: "sales: 12000",
            createdAt: artifact.createdAt,
          },
          {
            id: "evidence-2",
            artifactId: artifact.id,
            claimId: "decision-overall-score",
            claimText: "选品决策评分为 4.98，结论：暂缓观望",
            claimKind: "agent_judgment",
            sourceFilePath: "data.json",
            jsonPath: "$.decision.overall_score",
            rowSelector: {},
            quote: "overall_score: 4.98",
            createdAt: artifact.createdAt,
          },
          {
            id: "evidence-3",
            artifactId: artifact.id,
            claimId: "market-source-products",
            claimText: "市场销量、价格、集中度等结论可追溯到原始产品样本",
            claimKind: "source_data",
            sourceFilePath: "raw/top100.json",
            jsonPath: "$",
            rowSelector: {},
            quote: "",
            createdAt: artifact.createdAt,
          },
          {
            id: "evidence-4",
            artifactId: artifact.id,
            claimId: "voc-dimensions",
            claimText: "VOC 总结来自差评维度归类",
            claimKind: "agent_judgment",
            sourceFilePath: "data.json",
            jsonPath: "$.voc_analysis.dimensions",
            rowSelector: {},
            quote: "",
            createdAt: artifact.createdAt,
          },
          {
            id: "evidence-5",
            artifactId: artifact.id,
            claimId: "voc-raw-reviews",
            claimText: "VOC 维度归类可追溯到原始竞品差评文本",
            claimKind: "source_data",
            sourceFilePath: "raw/competitor_reviews.json",
            jsonPath: "$",
            rowSelector: {},
            quote: "",
            createdAt: artifact.createdAt,
          },
        ],
      });
    }
    if (url.startsWith("/api/artifacts/file/")) {
      const decoded = decodeURIComponent(url.replace("/api/artifacts/file/", ""));
      if (decoded.endsWith("report.md")) return new Response("# 主报告\n\n## 结论\n\n暂缓观望。\n\n## 市场概况\n\nTop100 月销量为 12000。\n\n## VOC 差评分析\n\n容量虚标问题明显。");
      if (decoded.endsWith("dashboard.html")) return new Response("<!doctype html><html><body><h1>选品分析看板</h1></body></html>", { headers: { "Content-Type": "text/html" } });
      if (decoded.endsWith("data.json")) return Response.json({ market: { sales: 12000 }, decision: { overall_score: 4.98 }, voc_analysis: { dimensions: [{ dimension: "容量虚标" }] } });
      if (decoded.endsWith("raw/competitor_reviews.json")) return Response.json({ B000000001: [{ "评星": 1, "标题": "Only filled a few balloons", "评论": "The tank did not fill the promised amount." }] });
      if (decoded.endsWith("raw/top100.json")) return Response.json([{ ASIN: "B000000001", "月销量": 12000 }]);
    }
    return new Response("not found", { status: 404 });
  };
});

afterEach(() => {
  cleanup?.();
  cleanup = null;
});

test("report workspace explains artifact packages and can return to chat", async () => {
  let closed = false;
  const rendered = await renderReact(<ReportWorkspace onClose={() => { closed = true; }} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.match(rendered.container.textContent || "", /调研产物包/);
  assert.match(rendered.container.textContent || "", /helium tank for balloons · US/);
  assert.match(rendered.container.textContent || "", /产物关系/);
  assert.match(rendered.container.textContent || "", /证据口径/);

  const returnButton = Array.from(rendered.container.querySelectorAll("button"))
    .find((button) => button.textContent === "返回聊天");
  assert.ok(returnButton);
  await click(returnButton);
  assert.equal(closed, true);
});

test("report workspace puts the return action on the left side of the top bar", async () => {
  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const topbar = rendered.container.querySelector(".report-workspace-topbar");
  assert.ok(topbar);
  assert.equal(topbar.firstElementChild?.textContent, "返回聊天");
  assert.match(topbar.children[1]?.textContent || "", /报告工作台/);
});

test("evidence click previews source data without replacing the report body", async () => {
  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const evidenceButton = Array.from(rendered.container.querySelectorAll(".report-evidence-row button"))
    .find((button) => button.textContent?.includes("Top100 月销量"));
  assert.ok(evidenceButton);
  await click(evidenceButton);
  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.match(rendered.container.querySelector(".reader-surface")?.textContent || "", /主报告/);
  assert.match(rendered.container.textContent || "", /当前证据来源/);
  assert.match(rendered.container.textContent || "", /\$\.market\.sales/);
  assert.match(rendered.container.textContent || "", /12000/);
});

test("VOC evidence opens the raw review source, not only the summarized data", async () => {
  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const vocSection = rendered.container.querySelector('[data-section-key="voc差评分析"]');
  assert.ok(vocSection);
  assert.match(vocSection.textContent || "", /VOC 总结来自差评维度归类/);
  assert.match(vocSection.textContent || "", /VOC 维度归类可追溯到原始竞品差评文本/);

  const rawReviewButton = Array.from(vocSection.querySelectorAll("button"))
    .find((button) => button.getAttribute("data-claim-id") === "voc-raw-reviews");
  assert.ok(rawReviewButton);
  await click(rawReviewButton);
  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.match(rendered.container.textContent || "", /competitor_reviews\.json/);
  assert.match(rendered.container.textContent || "", /Only filled a few balloons/);
});

test("report reader and evidence source are in a resizable split pane", async () => {
  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const group = rendered.container.querySelector("#report-evidence-split");
  const separator = rendered.container.querySelector("#report-evidence-resize-handle");
  assert.ok(group);
  assert.ok(separator);
  assert.equal(separator.getAttribute("role"), "separator");
  assert.equal(separator.getAttribute("aria-label"), "调整报告正文和证据来源宽度");
  assert.ok(group.querySelector("#report-reader-panel .reader-surface"));
  assert.ok(group.querySelector("#report-evidence-panel .artifact-evidence-panel"));
});

test("report workspace attaches evidence to the relevant report sections", async () => {
  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.equal(rendered.container.querySelector(".report-evidence-strip"), null);

  const conclusionSection = rendered.container.querySelector('[data-section-key="结论"]');
  const marketSection = rendered.container.querySelector('[data-section-key="市场概况"]');
  assert.ok(conclusionSection);
  assert.ok(marketSection);
  assert.match(conclusionSection?.textContent || "", /选品决策评分为 4\.98/);
  assert.doesNotMatch(conclusionSection?.textContent || "", /Top100 月销量为 12000/);
  assert.match(marketSection?.textContent || "", /Top100 月销量为 12000/);

  const marketEvidenceButton = Array.from(marketSection?.querySelectorAll("button") || [])
    .find((button) => button.getAttribute("data-claim-id") === "market-top100-sales");
  assert.ok(marketEvidenceButton);
  await click(marketEvidenceButton);
  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.match(rendered.container.textContent || "", /\$\.market\.sales/);
  assert.match(rendered.container.textContent || "", /12000/);
});

test("report workspace highlights the main report and dashboard as primary artifacts", async () => {
  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const primary = rendered.container.querySelector(".primary-artifact-switcher");
  assert.ok(primary);
  assert.match(primary.textContent || "", /主报告/);
  assert.match(primary.textContent || "", /选品分析看板/);
  assert.match(primary.textContent || "", /阅读结论和逐段出处/);
  assert.match(primary.textContent || "", /查看可视化指标/);

  const secondaryTabs = rendered.container.querySelector(".file-tabs");
  assert.ok(secondaryTabs);
  assert.doesNotMatch(secondaryTabs.textContent || "", /主报告/);
  assert.doesNotMatch(secondaryTabs.textContent || "", /选品分析看板/);
});

test("dashboard keeps the evidence panel and exposes dashboard evidence shortcuts", async () => {
  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const dashboardButton = Array.from(rendered.container.querySelectorAll(".primary-artifact-card"))
    .find((button) => button.textContent?.includes("选品分析看板"));
  assert.ok(dashboardButton);
  await click(dashboardButton);
  await new Promise((resolve) => setTimeout(resolve, 20));

  const surface = rendered.container.querySelector(".reader-surface");
  assert.ok(surface?.querySelector(".dashboard-reader"));
  assert.ok(surface?.querySelector(".dashboard-frame"));
  assert.match(surface?.textContent || "", /看板证据入口/);
  assert.match(surface?.textContent || "", /Top100 月销量为 12000/);
  assert.match(rendered.container.textContent || "", /源证据/);

  const dashboardEvidenceButton = surface?.querySelector('[data-dashboard-evidence-id="market-top100-sales"]');
  assert.ok(dashboardEvidenceButton);
  await click(dashboardEvidenceButton);
  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.match(rendered.container.textContent || "", /当前证据来源/);
  assert.match(rendered.container.textContent || "", /\$\.market\.sales/);
});

test("report workspace syncs the active file into the URL and can reset to the main report", async () => {
  setupDom("http://localhost/?workspace=reports&open=product-research-reports%2Fhelium_tank_for_balloons_US_20260625%2Freport.md");
  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const dashboardButton = Array.from(rendered.container.querySelectorAll(".primary-artifact-card"))
    .find((button) => button.textContent?.includes("选品分析看板"));
  assert.ok(dashboardButton);
  await click(dashboardButton);
  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.match(window.location.search, /workspace=reports/);
  assert.match(decodeURIComponent(window.location.search), /dashboard\.html/);

  const resetButton = Array.from(rendered.container.querySelectorAll("button"))
    .find((button) => button.textContent === "恢复主展示");
  assert.ok(resetButton);
  await click(resetButton);
  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.match(decodeURIComponent(window.location.search), /report\.md/);
  assert.match(rendered.container.querySelector(".reader-surface")?.textContent || "", /主报告/);
});

test("report workspace restores a dashboard URL even when the matching artifact is not first", async () => {
  const otherArtifact = {
    ...artifact,
    id: "artifact-other",
    reportKind: "category-selection",
    title: "other_report",
    mainPath: "category-reports/other_report/report.md",
    rootDir: "category-reports",
    metadata: { folder: "category-reports/other_report", fileCount: 1 },
  };
  setupDom("http://localhost/?workspace=reports&open=product-research-reports%2Fhelium_tank_for_balloons_US_20260625%2Fdashboard.html");
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url === "/api/artifacts") {
      return Response.json([otherArtifact, artifact]);
    }
    if (url === "/api/artifacts/artifact-other") {
      return Response.json({
        artifact: otherArtifact,
        files: [{ ...files[0], artifactId: otherArtifact.id, path: otherArtifact.mainPath }],
        evidence: [],
      });
    }
    if (url === "/api/artifacts/artifact-1") {
      return Response.json({ artifact, files, evidence: [] });
    }
    return new Response("ok");
  };

  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.match(rendered.container.textContent || "", /helium tank for balloons · US/);
  assert.ok(rendered.container.querySelector(".dashboard-reader"));
  assert.match(decodeURIComponent(window.location.search), /dashboard\.html/);
});
