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
        "## 结论",
        "",
        "暂缓观望，综合评分 4.98。",
        "",
        "## 市场概况",
        "",
        "Top100 月销量为 12000。",
      ].join("\n")}
      reportKind="product-research"
      evidence={[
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
      ]}
    />,
  );
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  const rows = Array.from(rendered.container.querySelectorAll(".report-evidence-row"));
  const decisionRow = rows.find((row) => row.textContent?.includes("暂缓观望"));
  const marketRow = rows.find((row) => row.textContent?.includes("Top100 月销量"));

  assert.ok(decisionRow);
  assert.ok(marketRow);
  assert.equal(decisionRow?.getAttribute("data-evidence-ids"), "decision-overall-score");
  assert.equal(marketRow?.getAttribute("data-evidence-ids"), "market-top100-sales");
  assert.equal(rendered.container.querySelector(".report-evidence-strip"), null);
});
