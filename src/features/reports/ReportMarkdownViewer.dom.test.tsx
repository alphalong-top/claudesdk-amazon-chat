import { strict as assert } from "node:assert";
import { afterEach, beforeEach, test } from "node:test";
import React from "react";
import { ReportMarkdownViewer } from "./ReportMarkdownViewer";
import { renderReact, setupDom } from "../../test/domTestUtils";

let cleanup: (() => void) | null = null;

beforeEach(() => {
  setupDom();
});

afterEach(() => {
  cleanup?.();
  cleanup = null;
});

test("report markdown viewer attaches evidence to the matching content block", async () => {
  const rendered = await renderReact(
    <ReportMarkdownViewer
      content={[
        "# 主报告",
        "",
        "## 数据口径说明",
        "",
        "原始 Top100 被气球污染，筛出 39 个有效氦气罐样本。",
        "",
        "## 结论",
        "",
        "暂缓观望，综合评分 4.98。",
        "",
        "## 市场概况",
        "",
        "Top100 月销量为 12000。",
        "",
        "## 关键词需求",
        "",
        "helium tank for balloons 月搜 72996，广告必须否定 balloon pump。",
        "",
        "## 代表竞品",
        "",
        "B000000001 月销量 12000，星级 4.0。",
        "",
        "## 产品矩阵建议",
        "",
        "13L 中罐保守承诺，基于容量虚标和阀门痛点。",
      ].join("\n")}
      reportKind="product-research"
      evidence={[
        {
          id: "evidence-scope-filtered",
          artifactId: "artifact-1",
          claimId: "scope-source-filtered-products",
          claimText: "有效样本口径可追溯到筛选后的原始产品样本",
          claimKind: "source_data",
          sourceFilePath: "raw/helium_tank_candidates.json",
          jsonPath: "$",
          rowSelector: {},
          quote: "",
          createdAt: Date.now(),
        },
        {
          id: "evidence-scope-category",
          artifactId: "artifact-1",
          claimId: "scope-source-category-top100",
          claimText: "原始类目 Top100 可用于核对搜索意图污染和类目映射偏差",
          claimKind: "source_data",
          sourceFilePath: "raw/top100.json",
          jsonPath: "$",
          rowSelector: {},
          quote: "",
          createdAt: Date.now(),
        },
        {
          id: "evidence-decision",
          artifactId: "artifact-1",
          claimId: "decision-overall-score",
          claimText: "选品决策评分为 4.98，结论：暂缓观望",
          claimKind: "agent_judgment",
          sourceFilePath: "data.json",
          jsonPath: "$.decision.overall_score",
          rowSelector: {},
          quote: "overall_score: 4.98",
          createdAt: Date.now(),
        },
        {
          id: "evidence-decision-products",
          artifactId: "artifact-1",
          claimId: "decision-source-products",
          claimText: "选品决策参考了原始产品样本、销量、价格和竞争集中度",
          claimKind: "source_data",
          sourceFilePath: "raw/helium_tank_candidates.json",
          jsonPath: "$",
          rowSelector: {},
          quote: "",
          createdAt: Date.now(),
        },
        {
          id: "evidence-decision-voc",
          artifactId: "artifact-1",
          claimId: "decision-source-voc",
          claimText: "选品决策参考了原始竞品差评样本",
          claimKind: "source_data",
          sourceFilePath: "raw/competitor_reviews.json",
          jsonPath: "$",
          rowSelector: {},
          quote: "",
          createdAt: Date.now(),
        },
        {
          id: "evidence-market",
          artifactId: "artifact-1",
          claimId: "market-top100-sales",
          claimText: "Top100 月销量为 12000",
          claimKind: "source_data",
          sourceFilePath: "data.json",
          jsonPath: "$.market.sales",
          rowSelector: {},
          quote: "sales: 12000",
          createdAt: Date.now(),
        },
        {
          id: "evidence-market-products",
          artifactId: "artifact-1",
          claimId: "market-source-products",
          claimText: "市场销量、价格、集中度等结论可追溯到原始产品样本",
          claimKind: "source_data",
          sourceFilePath: "raw/helium_tank_candidates.json",
          jsonPath: "$",
          rowSelector: {},
          quote: "",
          createdAt: Date.now(),
        },
        {
          id: "evidence-keyword-source",
          artifactId: "artifact-1",
          claimId: "keyword-source-raw",
          claimText: "关键词需求和流量污染判断可追溯到原始关键词数据",
          claimKind: "source_data",
          sourceFilePath: "raw/keywords.json",
          jsonPath: "$",
          rowSelector: {},
          quote: "",
          createdAt: Date.now(),
        },
        {
          id: "evidence-competitor-source",
          artifactId: "artifact-1",
          claimId: "competitor-source-products",
          claimText: "代表竞品可追溯到筛选后的原始产品样本",
          claimKind: "source_data",
          sourceFilePath: "raw/helium_tank_candidates.json",
          jsonPath: "$",
          rowSelector: {},
          quote: "",
          createdAt: Date.now(),
        },
        {
          id: "evidence-matrix",
          artifactId: "artifact-1",
          claimId: "product-matrix-recommendations",
          claimText: "产品矩阵建议来自市场分布、VOC 痛点和履约壁垒的综合判断",
          claimKind: "agent_judgment",
          sourceFilePath: "data.json",
          jsonPath: "$.product_matrix",
          rowSelector: {},
          quote: "",
          createdAt: Date.now(),
        },
        {
          id: "evidence-matrix-reviews",
          artifactId: "artifact-1",
          claimId: "product-matrix-source-reviews",
          claimText: "产品矩阵建议参考了原始差评中的容量、浮空时间和阀门痛点",
          claimKind: "source_data",
          sourceFilePath: "raw/competitor_reviews.json",
          jsonPath: "$",
          rowSelector: {},
          quote: "",
          createdAt: Date.now(),
        },
      ]}
    />,
  );
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const rows = Array.from(rendered.container.querySelectorAll(".report-evidence-row"));
  const scopeRow = rows.find((row) => row.textContent?.includes("筛出 39 个有效氦气罐样本"));
  const decisionRow = rows.find((row) => row.textContent?.includes("暂缓观望"));
  const marketRow = rows.find((row) => row.textContent?.includes("Top100 月销量"));
  const keywordRow = rows.find((row) => row.textContent?.includes("月搜 72996"));
  const competitorRow = rows.find((row) => row.textContent?.includes("B000000001"));
  const matrixRow = rows.find((row) => row.textContent?.includes("13L 中罐"));

  assert.ok(scopeRow);
  assert.ok(decisionRow);
  assert.ok(marketRow);
  assert.ok(keywordRow);
  assert.ok(competitorRow);
  assert.ok(matrixRow);
  assert.match(scopeRow?.getAttribute("data-evidence-ids") || "", /scope-source-filtered-products/);
  assert.match(scopeRow?.getAttribute("data-evidence-ids") || "", /scope-source-category-top100/);
  assert.match(decisionRow?.getAttribute("data-evidence-ids") || "", /decision-overall-score/);
  assert.match(decisionRow?.getAttribute("data-evidence-ids") || "", /decision-source-products/);
  assert.match(decisionRow?.getAttribute("data-evidence-ids") || "", /decision-source-voc/);
  assert.match(decisionRow?.querySelector(".report-evidence-trigger")?.textContent || "", /出处3/);
  assert.match(decisionRow?.querySelector(".report-evidence-popover")?.textContent || "", /原始产品样本/);
  assert.match(decisionRow?.querySelector(".report-evidence-popover")?.textContent || "", /原始竞品差评样本/);
  assert.match(marketRow?.getAttribute("data-evidence-ids") || "", /market-top100-sales/);
  assert.match(marketRow?.getAttribute("data-evidence-ids") || "", /market-source-products/);
  assert.match(marketRow?.querySelector(".report-evidence-trigger")?.textContent || "", /出处/);
  assert.match(keywordRow?.getAttribute("data-evidence-ids") || "", /keyword-source-raw/);
  assert.match(competitorRow?.getAttribute("data-evidence-ids") || "", /competitor-source-products/);
  assert.match(matrixRow?.getAttribute("data-evidence-ids") || "", /product-matrix-recommendations/);
  assert.match(matrixRow?.getAttribute("data-evidence-ids") || "", /product-matrix-source-reviews/);
  assert.equal(rendered.container.querySelector(".report-evidence-strip"), null);
});

test("category report recommendations and risks link to their source evidence", async () => {
  const rendered = await renderReact(
    <ReportMarkdownViewer
      content={[
        "# helium tank for balloons (US) 品类选品分析报告",
        "",
        "## 五、选品建议",
        "",
        "- 低评论产品占比 0.0%，新品机会较少。",
        "- Amazon 占比较低，第三方卖家机会较大。",
        "",
        "### 5.3 风险提示",
        "",
        "- 头部品牌已建立一定优势（CR3 = 43.81%）",
        "- 平均评论数 3295，评论门槛较高",
      ].join("\n")}
      reportKind="category-selection"
      evidence={[
        {
          id: "category-total",
          artifactId: "artifact-1",
          claimId: "category-total-score",
          claimText: "五维评分总分为 62/100",
          claimKind: "computed_metric",
          sourceFilePath: "scores.json",
          jsonPath: "$.total_score",
          rowSelector: {},
          quote: "total_score: 62",
          createdAt: Date.now(),
        },
        {
          id: "category-products",
          artifactId: "artifact-1",
          claimId: "category-recommendation-source-products",
          claimText: "选品建议可追溯到 Top100 产品的价格、销量、评论和品牌样本",
          claimKind: "source_data",
          sourceFilePath: "top_products.json",
          jsonPath: "$",
          rowSelector: {},
          quote: "count: 100",
          createdAt: Date.now(),
        },
        {
          id: "category-risks",
          artifactId: "artifact-1",
          claimId: "category-risk-source-stats",
          claimText: "风险提示可追溯到类目集中度、评论门槛和自营占比统计",
          claimKind: "source_data",
          sourceFilePath: "data.json",
          jsonPath: "$.类目统计报告",
          rowSelector: {},
          quote: "",
          createdAt: Date.now(),
        },
        {
          id: "category-cr3",
          artifactId: "artifact-1",
          claimId: "category-competition-concentration",
          claimText: "头部品牌集中度来自 Sorftime 类目统计：销量前三的品牌月销量占比:43.81%",
          claimKind: "source_data",
          sourceFilePath: "data.json",
          jsonPath: "$.类目统计报告.top3_brands_sales_volume_share",
          rowSelector: {},
          quote: "43.81%",
          createdAt: Date.now(),
        },
        {
          id: "category-low-review",
          artifactId: "artifact-1",
          claimId: "category-low-review-share",
          claimText: "新品机会和评论门槛判断参考低评论产品占比：评价数量300以下产品月销量占比：1.85%",
          claimKind: "source_data",
          sourceFilePath: "data.json",
          jsonPath: "$.类目统计报告.low_reviews_sales_volume_share",
          rowSelector: {},
          quote: "1.85%",
          createdAt: Date.now(),
        },
        {
          id: "category-amazon",
          artifactId: "artifact-1",
          claimId: "category-amazon-owned-share",
          claimText: "平台自营风险参考 Amazon 自营销量占比：亚马逊自营月销量占比:13.38%",
          claimKind: "source_data",
          sourceFilePath: "data.json",
          jsonPath: "$.类目统计报告.amazonOwned_sales_volume_share",
          rowSelector: {},
          quote: "13.38%",
          createdAt: Date.now(),
        },
      ]}
    />,
  );
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const recommendationRow = Array.from(rendered.container.querySelectorAll(".report-evidence-row"))
    .find((row) => row.textContent?.includes("新品机会较少"));
  const riskRow = Array.from(rendered.container.querySelectorAll(".report-evidence-row"))
    .find((row) => row.textContent?.includes("CR3 = 43.81%"));

  assert.ok(recommendationRow);
  assert.ok(riskRow);
  assert.match(recommendationRow?.getAttribute("data-evidence-ids") || "", /category-recommendation-source-products/);
  assert.match(recommendationRow?.getAttribute("data-evidence-ids") || "", /category-low-review-share/);
  assert.match(recommendationRow?.getAttribute("data-evidence-ids") || "", /category-amazon-owned-share/);
  assert.match(riskRow?.getAttribute("data-evidence-ids") || "", /category-risk-source-stats/);
  assert.match(riskRow?.getAttribute("data-evidence-ids") || "", /category-competition-concentration/);
});
