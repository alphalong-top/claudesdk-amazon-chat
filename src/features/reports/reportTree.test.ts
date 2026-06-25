import { strict as assert } from "node:assert";
import { test } from "node:test";
import { flattenReportTree } from "./reportTree";

test("flattenReportTree extracts files with report group labels", () => {
  const files = flattenReportTree([
    {
      name: "product-research-reports",
      path: "product-research-reports",
      type: "directory",
      children: [
        {
          name: "helium_US",
          path: "product-research-reports/helium_US",
          type: "directory",
          children: [
            { name: "report.md", path: "product-research-reports/helium_US/report.md", type: "file" },
          ],
        },
      ],
    },
  ]);

  assert.deepEqual(files, [
    {
      name: "report.md",
      path: "product-research-reports/helium_US/report.md",
      group: "product-research-reports",
      kind: "markdown",
    },
  ]);
});
