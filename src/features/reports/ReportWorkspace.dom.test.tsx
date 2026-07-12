import { strict as assert } from "node:assert";
import { afterEach, beforeEach, test } from "node:test";
import React from "react";
import { ReportWorkspace } from "./ReportWorkspace";
import { click, input, renderReact, setupDom } from "../../test/domTestUtils";

let cleanup: (() => void) | null = null;

function writeFrameDocument(frame: HTMLIFrameElement, bodyHtml: string, height: number) {
  const frameDocument = frame.contentDocument;
  assert.ok(frameDocument);
  frameDocument.open();
  frameDocument.write(`<!doctype html><html><body>${bodyHtml}</body></html>`);
  frameDocument.close();
  Object.defineProperty(frameDocument.documentElement, "scrollHeight", { configurable: true, value: height });
  Object.defineProperty(frameDocument.body, "scrollHeight", { configurable: true, value: height });
  return frameDocument;
}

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
  assert.equal(rendered.container.querySelector(".artifact-summary-strip"), null);

  const returnButton = Array.from(rendered.container.querySelectorAll("button"))
    .find((button) => button.textContent === "返回聊天");
  assert.ok(returnButton);
  await click(returnButton);
  assert.equal(closed, true);
});

test("report workspace shows the workflow run date instead of the artifact index refresh time", async () => {
  const indexedLaterArtifact = {
    ...artifact,
    title: "helium_tank_for_balloons_at_home_US_20260626",
    mainPath: "product-research-reports/helium_tank_for_balloons_at_home_US_20260626/report.md",
    metadata: { folder: "product-research-reports/helium_tank_for_balloons_at_home_US_20260626", fileCount: 35 },
    updatedAt: Date.parse("2026-07-01T14:59:00Z"),
  };

  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url === "/api/artifacts") return Response.json([indexedLaterArtifact]);
    if (url === "/api/artifacts/artifact-1") {
      return Response.json({
        artifact: indexedLaterArtifact,
        files: [{ ...files[0], path: indexedLaterArtifact.mainPath }],
        evidence: [],
      });
    }
    if (url.startsWith("/api/artifacts/file/")) return new Response("# 旧报告");
    return new Response("not found", { status: 404 });
  };

  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const header = rendered.container.querySelector(".artifact-header");
  assert.ok(header);
  assert.match(header.textContent || "", /2026-06-26/);
  assert.doesNotMatch(header.textContent || "", /07\/01/);
  assert.doesNotMatch(header.textContent || "", /22:59/);
});

test("report workspace lists artifact packages by workflow kind and run date", async () => {
  const artifact20260625 = {
    ...artifact,
    id: "artifact-20260625",
    title: "helium_tank_for_balloons_US_20260625",
    mainPath: "category-reports/helium_tank_for_balloons_US_20260625/report.md",
    rootDir: "category-reports",
    reportKind: "category-selection",
    metadata: { folder: "category-reports/helium_tank_for_balloons_US_20260625", fileCount: 7 },
    updatedAt: Date.parse("2026-06-26T12:10:00Z"),
  };
  const artifact20260626 = {
    ...artifact,
    id: "artifact-20260626",
    title: "helium_tank_for_balloons_at_home_US_20260626",
    mainPath: "product-research-reports/helium_tank_for_balloons_at_home_US_20260626/report.md",
    metadata: { folder: "product-research-reports/helium_tank_for_balloons_at_home_US_20260626", fileCount: 37 },
    updatedAt: Date.parse("2026-06-26T12:09:00Z"),
  };
  const artifact20260624 = {
    ...artifact,
    id: "artifact-20260624",
    title: "helium_tank_for_balloons_US_20260624",
    mainPath: "product-research-reports/helium_tank_for_balloons_US_20260624/report.md",
    metadata: { folder: "product-research-reports/helium_tank_for_balloons_US_20260624", fileCount: 32 },
    updatedAt: Date.parse("2026-06-26T12:08:00Z"),
  };

  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url === "/api/artifacts") {
      return Response.json([artifact20260625, artifact20260626, artifact20260624]);
    }
    if (url === "/api/artifacts/artifact-20260626") {
      return Response.json({ artifact: artifact20260626, files: [{ ...files[0], artifactId: artifact20260626.id, path: artifact20260626.mainPath }], evidence: [] });
    }
    return new Response("not found", { status: 404 });
  };

  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const groups = Array.from(rendered.container.querySelectorAll(".artifact-kind-group"));
  assert.equal(groups.length, 2);
  assert.equal(groups[0].classList.contains("artifact-kind-group--product-research"), true);
  assert.equal(groups[1].classList.contains("artifact-kind-group--category-selection"), true);
  assert.match(groups[0].textContent || "", /产品深度调研/);
  assert.match(groups[1].textContent || "", /品类选品/);

  const cards = Array.from(rendered.container.querySelectorAll(".artifact-card"));
  assert.equal(cards.length, 3);
  assert.match(cards[0].textContent || "", /2026-06-26/);
  assert.match(cards[0].textContent || "", /37 个文件/);
  assert.match(cards[0].textContent || "", /helium tank for balloons at home · US/);
  assert.equal(cards[0].querySelector(".artifact-card-title")?.getAttribute("title"), "helium tank for balloons at home · US");
  assert.match(cards[1].textContent || "", /2026-06-24/);
  assert.match(cards[2].textContent || "", /2026-06-25/);
});

test("report workspace refresh button explicitly refreshes the artifact index", async () => {
  const refreshedArtifact = {
    ...artifact,
    id: "artifact-refreshed",
    title: "fresh_report_US_20260701_120000",
    mainPath: "product-research-reports/fresh_report_US_20260701_120000/report.md",
    metadata: { folder: "product-research-reports/fresh_report_US_20260701_120000", fileCount: 1 },
  };
  const requests: Array<{ url: string; method: string }> = [];

  globalThis.fetch = async (input, init) => {
    const url = String(input);
    const method = init?.method || "GET";
    requests.push({ url, method });
    if (url === "/api/artifacts" && method === "GET") return Response.json([]);
    if (url === "/api/artifacts/refresh" && method === "POST") return Response.json({ artifacts: [refreshedArtifact] });
    if (url === "/api/artifacts/artifact-refreshed") return Response.json({ artifact: refreshedArtifact, files: [{ ...files[0], artifactId: refreshedArtifact.id, path: refreshedArtifact.mainPath }], evidence: [] });
    if (url.startsWith("/api/artifacts/file/")) return new Response("# Fresh report");
    return new Response("not found", { status: 404 });
  };

  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;
  await new Promise((resolve) => setTimeout(resolve, 20));

  const refresh = Array.from(rendered.container.querySelectorAll("button"))
    .find((button) => button.textContent === "刷新");
  assert.ok(refresh);
  await click(refresh);
  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.ok(requests.some((request) => request.url === "/api/artifacts/refresh" && request.method === "POST"));
  assert.match(rendered.container.textContent || "", /fresh report · US/);
});

test("report workspace collapses artifact kind groups and reopens the active group", async () => {
  const categoryArtifact = {
    ...artifact,
    id: "artifact-category",
    title: "party_balloons_US_20260625",
    mainPath: "category-reports/party_balloons_US_20260625/report.md",
    rootDir: "category-reports",
    reportKind: "category-selection",
    metadata: { folder: "category-reports/party_balloons_US_20260625", fileCount: 7 },
  };
  const productArtifact = {
    ...artifact,
    id: "artifact-product",
    title: "helium_tank_for_balloons_US_20260626_192530",
    mainPath: "product-research-reports/helium_tank_for_balloons_US_20260626_192530/report.md",
    metadata: { folder: "product-research-reports/helium_tank_for_balloons_US_20260626_192530", fileCount: 37 },
  };

  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url === "/api/artifacts") return Response.json([categoryArtifact, productArtifact]);
    if (url === "/api/artifacts/artifact-category") {
      return Response.json({ artifact: categoryArtifact, files: [{ ...files[0], artifactId: categoryArtifact.id, path: categoryArtifact.mainPath }], evidence: [] });
    }
    if (url === "/api/artifacts/artifact-product") {
      return Response.json({ artifact: productArtifact, files: [{ ...files[0], artifactId: productArtifact.id, path: productArtifact.mainPath }], evidence: [] });
    }
    if (url.startsWith("/api/artifacts/file/")) return new Response("# Report");
    return new Response("not found", { status: 404 });
  };

  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;
  await new Promise((resolve) => setTimeout(resolve, 20));

  const groupButtons = Array.from(rendered.container.querySelectorAll(".artifact-kind-group-heading"));
  const productGroup = groupButtons.find((button) => button.textContent?.includes("产品深度调研"));
  assert.ok(productGroup);
  assert.equal(productGroup.getAttribute("aria-expanded"), "true");

  await click(productGroup as HTMLButtonElement);
  assert.equal(productGroup.getAttribute("aria-expanded"), "false");
  assert.doesNotMatch(productGroup.closest(".artifact-kind-group")?.textContent || "", /helium tank for balloons · US/);

  const categoryCard = Array.from(rendered.container.querySelectorAll(".artifact-card"))
    .find((button) => button.textContent?.includes("party balloons · US"));
  assert.ok(categoryCard);
  await click(categoryCard as HTMLButtonElement);
  await new Promise((resolve) => setTimeout(resolve, 20));

  await input(rendered.container.querySelector(".artifact-search-input") as HTMLInputElement, "helium");
  await new Promise((resolve) => setTimeout(resolve, 20));

  const visibleProductGroup = Array.from(rendered.container.querySelectorAll(".artifact-kind-group-heading"))
    .find((button) => button.textContent?.includes("产品深度调研"));
  assert.ok(visibleProductGroup);
  assert.equal(visibleProductGroup.getAttribute("aria-expanded"), "true");
  assert.match(visibleProductGroup.closest(".artifact-kind-group")?.textContent || "", /helium tank for balloons · US/);
});

test("report workspace shows artifact package titles without truncating them into ellipses", async () => {
  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const title = rendered.container.querySelector(".artifact-card-title");
  assert.ok(title);
  assert.doesNotMatch(title.textContent || "", /\.\.\./);
  assert.match(title.textContent || "", /helium tank for balloons/);
  assert.equal(title.classList.contains("artifact-card-title"), true);
});

test("report workspace groups artifact packages by workflow kind", async () => {
  const categoryArtifact = {
    ...artifact,
    id: "artifact-category",
    title: "helium_tank_for_balloons_US_20260625",
    mainPath: "category-reports/helium_tank_for_balloons_US_20260625/report.md",
    rootDir: "category-reports",
    reportKind: "category-selection",
    metadata: { folder: "category-reports/helium_tank_for_balloons_US_20260625", fileCount: 7 },
  };
  const productArtifact = {
    ...artifact,
    id: "artifact-product",
    title: "helium_tank_for_balloons_at_home_US_20260626_192530",
    mainPath: "product-research-reports/helium_tank_for_balloons_at_home_US_20260626_192530/report.md",
    metadata: { folder: "product-research-reports/helium_tank_for_balloons_at_home_US_20260626_192530", fileCount: 37 },
  };

  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url === "/api/artifacts") {
      return Response.json([categoryArtifact, productArtifact]);
    }
    if (url === "/api/artifacts/artifact-product") {
      return Response.json({ artifact: productArtifact, files: [{ ...files[0], artifactId: productArtifact.id, path: productArtifact.mainPath }], evidence: [] });
    }
    return new Response("not found", { status: 404 });
  };

  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const groups = Array.from(rendered.container.querySelectorAll(".artifact-kind-group"));
  assert.equal(groups.length, 2);
  assert.match(groups[0].textContent || "", /产品深度调研/);
  assert.match(groups[0].textContent || "", /1 份/);
  assert.match(groups[1].textContent || "", /品类选品/);
  assert.match(groups[1].textContent || "", /1 份/);
});

test("report workspace filters artifact packages by search text", async () => {
  const categoryArtifact = {
    ...artifact,
    id: "artifact-category",
    title: "party_balloons_US_20260625",
    mainPath: "category-reports/party_balloons_US_20260625/report.md",
    rootDir: "category-reports",
    reportKind: "category-selection",
    metadata: { folder: "category-reports/party_balloons_US_20260625", fileCount: 7 },
  };
  const productArtifact = {
    ...artifact,
    id: "artifact-product",
    title: "helium_tank_for_balloons_US_20260626_192530",
    mainPath: "product-research-reports/helium_tank_for_balloons_US_20260626_192530/report.md",
    metadata: { folder: "product-research-reports/helium_tank_for_balloons_US_20260626_192530", fileCount: 37 },
  };

  globalThis.fetch = async (request) => {
    const url = String(request);
    if (url === "/api/artifacts") return Response.json([categoryArtifact, productArtifact]);
    if (url === "/api/artifacts/artifact-category") {
      return Response.json({ artifact: categoryArtifact, files: [{ ...files[0], artifactId: categoryArtifact.id, path: categoryArtifact.mainPath }], evidence: [] });
    }
    if (url === "/api/artifacts/artifact-product") {
      return Response.json({ artifact: productArtifact, files: [{ ...files[0], artifactId: productArtifact.id, path: productArtifact.mainPath }], evidence: [] });
    }
    if (url.startsWith("/api/artifacts/file/")) return new Response("# Category report");
    return new Response("not found", { status: 404 });
  };

  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;
  await new Promise((resolve) => setTimeout(resolve, 20));

  const search = rendered.container.querySelector(".artifact-search-input") as HTMLInputElement | null;
  assert.ok(search);
  await input(search, "party");

  assert.match(rendered.container.textContent || "", /party balloons · US/);
  assert.doesNotMatch(rendered.container.textContent || "", /helium tank for balloons · US/);
  assert.equal(rendered.container.querySelectorAll(".artifact-kind-group").length, 1);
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
    .find((button) => button.getAttribute("data-claim-id") === "market-top100-sales");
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
  assert.match(vocSection.textContent || "", /出处/);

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
  assert.match(conclusionSection?.textContent || "", /出处/);
  assert.doesNotMatch(conclusionSection?.textContent || "", /Top100 月销量为 12000/);
  assert.match(marketSection?.textContent || "", /出处/);

  const marketEvidenceButton = Array.from(marketSection?.querySelectorAll("button") || [])
    .find((button) => button.getAttribute("data-claim-id") === "market-top100-sales");
  assert.ok(marketEvidenceButton);
  await click(marketEvidenceButton);
  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.match(rendered.container.textContent || "", /\$\.market\.sales/);
  assert.match(rendered.container.textContent || "", /12000/);
});

test("report workspace exposes compact report and dashboard tabs without repeating all files", async () => {
  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const primary = rendered.container.querySelector(".artifact-view-tabs");
  assert.ok(primary);
  assert.match(primary.textContent || "", /正文与出处/);
  assert.match(primary.textContent || "", /可视化指标/);
  assert.equal(rendered.container.querySelector(".file-tabs"), null);
  assert.equal(rendered.container.querySelector(".primary-artifact-switcher"), null);
});

test("dashboard opens directly without a repeated evidence shortcut block", async () => {
  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const dashboardButton = Array.from(rendered.container.querySelectorAll(".artifact-view-tab"))
    .find((button) => button.textContent?.includes("可视化指标"));
  assert.ok(dashboardButton);
  await click(dashboardButton);
  await new Promise((resolve) => setTimeout(resolve, 20));

  const surface = rendered.container.querySelector(".reader-surface");
  assert.ok(surface?.querySelector(".dashboard-reader"));
  assert.ok(surface?.querySelector(".dashboard-frame"));
  assert.doesNotMatch(surface?.textContent || "", /看板证据入口/);
  assert.equal(surface?.querySelector(".dashboard-evidence-shortcuts"), null);
  assert.match(rendered.container.textContent || "", /在正文或看板旁点“出处”查看来源/);
  assert.doesNotMatch(rendered.container.textContent || "", /报告正文外不再重复罗列整份证据清单/);
});

test("dashboard iframe expands to the loaded document height instead of nesting its own scrollbar", async () => {
  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const dashboardButton = Array.from(rendered.container.querySelectorAll(".artifact-view-tab"))
    .find((button) => button.textContent?.includes("可视化指标"));
  assert.ok(dashboardButton);
  await click(dashboardButton);
  await new Promise((resolve) => setTimeout(resolve, 20));

  const frame = rendered.container.querySelector(".dashboard-frame") as HTMLIFrameElement | null;
  assert.ok(frame);
  writeFrameDocument(frame, "<main><section style=\"height: 1840px\">完整看板</section></main>", 1840);

  frame.dispatchEvent(new Event("load"));
  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.equal(frame.style.height, "1840px");
  assert.equal(frame.getAttribute("scrolling"), "no");
});

test("dashboard attaches local evidence controls to matching visual sections", async () => {
  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const dashboardButton = Array.from(rendered.container.querySelectorAll(".artifact-view-tab"))
    .find((button) => button.textContent?.includes("可视化指标"));
  assert.ok(dashboardButton);
  await click(dashboardButton);
  await new Promise((resolve) => setTimeout(resolve, 20));

  const frame = rendered.container.querySelector(".dashboard-frame") as HTMLIFrameElement | null;
  assert.ok(frame);
  const frameDocument = writeFrameDocument(frame, `
    <section class="section">
      <div class="section-title">市场概况</div>
      <div class="kpi-grid">
        <div class="kpi-card"><div class="label">Top100 月销量</div><div class="value">12,000</div></div>
      </div>
    </section>
    <section class="section">
      <div class="section-title">VOC 分析 - 用户痛点洞察</div>
      <table><tbody><tr><td>容量虚标</td></tr></tbody></table>
    </section>
  `, 1200);

  frame.dispatchEvent(new Event("load"));
  await new Promise((resolve) => setTimeout(resolve, 20));

  const marketControl = frameDocument.querySelector('[data-dashboard-evidence-ids~="market-top100-sales"]');
  const vocControl = frameDocument.querySelector('[data-dashboard-evidence-ids~="voc-raw-reviews"]');
  assert.ok(marketControl);
  assert.ok(vocControl);
  assert.equal(frameDocument.querySelector(".dashboard-evidence-shortcuts"), null);

  const rawReviewButton = frameDocument.querySelector('[data-claim-id="voc-raw-reviews"]');
  assert.ok(rawReviewButton);
  await click(rawReviewButton);
  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.match(rendered.container.textContent || "", /competitor_reviews\.json/);
  assert.match(rendered.container.textContent || "", /Only filled a few balloons/);
});

test("report workspace syncs the active file into the URL and can reset to the main report", async () => {
  setupDom("http://localhost/?workspace=reports&open=product-research-reports%2Fhelium_tank_for_balloons_US_20260625%2Freport.md");
  const rendered = await renderReact(<ReportWorkspace onClose={() => undefined} />);
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const dashboardButton = Array.from(rendered.container.querySelectorAll(".artifact-view-tab"))
    .find((button) => button.textContent?.includes("可视化指标"));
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
