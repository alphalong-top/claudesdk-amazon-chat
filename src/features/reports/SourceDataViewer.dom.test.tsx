import { strict as assert } from "node:assert";
import { afterEach, beforeEach, test } from "node:test";
import React from "react";
import { SourceDataViewer } from "./SourceDataViewer";
import { click, renderReact, setupDom } from "../../test/domTestUtils";

let cleanup: (() => void) | null = null;

beforeEach(() => {
  setupDom();
});

afterEach(() => {
  cleanup?.();
  cleanup = null;
});

test("source data viewer renders json as structured tree and can switch to raw", async () => {
  const rendered = await renderReact(
    <SourceDataViewer
      path="product-research-reports/demo/data.json"
      content={JSON.stringify({ market: { sales: 12000, products: [{ asin: "A1" }] }, note: "hello" }, null, 2)}
      jsonPath="$.market.sales"
    />,
  );
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.match(rendered.container.textContent || "", /结构/);
  assert.match(rendered.container.textContent || "", /原文/);
  assert.match(rendered.container.textContent || "", /\$\.market\.sales/);
  assert.ok(rendered.container.querySelector("details"));
  assert.equal(rendered.container.querySelector("pre"), null);

  const rawButton = Array.from(rendered.container.querySelectorAll("button"))
    .find((button) => button.textContent === "原文");
  assert.ok(rawButton);
  await click(rawButton);
  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.ok(rendered.container.querySelector("pre"));
});

test("source data viewer highlights evidence manifests", async () => {
  const rendered = await renderReact(
    <SourceDataViewer
      path="product-research-reports/demo/evidence.json"
      content={JSON.stringify({
        claims: [
          {
            id: "decision-overall-score",
            text: "综合评分 62，建议谨慎进入",
            kind: "agent_judgment",
            sourceFilePath: "data.json",
            jsonPath: "$.decision.overall_score",
            quote: "overall_score: 62",
          },
        ],
      }, null, 2)}
      jsonPath={null}
    />,
  );
  cleanup = rendered.cleanup;

  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.match(rendered.container.textContent || "", /证据摘要/);
  assert.match(rendered.container.textContent || "", /综合评分 62/);
  assert.match(rendered.container.textContent || "", /AI 判断/);
  assert.match(rendered.container.textContent || "", /data\.json/);
  assert.match(rendered.container.textContent || "", /\$\.decision\.overall_score/);
});
