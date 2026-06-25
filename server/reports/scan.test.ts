import { strict as assert } from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { scanReportDirectories } from "./scan.js";

test("scanReportDirectories groups report folders into artifact candidates", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "amazonchat-report-scan-"));
  const reportRoot = path.join(root, "product-research-reports");
  const folder = path.join(reportRoot, "helium_US_20260625");
  fs.mkdirSync(path.join(folder, "raw"), { recursive: true });
  fs.writeFileSync(path.join(folder, "report.md"), "# Report");
  fs.writeFileSync(path.join(folder, "dashboard.html"), "<html></html>");
  fs.writeFileSync(path.join(folder, "data.json"), "{}");
  fs.writeFileSync(path.join(folder, "raw", "source.json"), "{}");

  const candidates = scanReportDirectories([
    { rootDir: reportRoot, publicPrefix: "product-research-reports", reportKind: "product-research" },
  ]);

  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].title, "helium_US_20260625");
  assert.equal(candidates[0].mainPath, "product-research-reports/helium_US_20260625/report.md");
  assert.deepEqual(
    candidates[0].files.map((file) => [file.role, file.path]),
    [
      ["main", "product-research-reports/helium_US_20260625/report.md"],
      ["dashboard", "product-research-reports/helium_US_20260625/dashboard.html"],
      ["data", "product-research-reports/helium_US_20260625/data.json"],
      ["raw", "product-research-reports/helium_US_20260625/raw/source.json"],
    ],
  );
});

test("scanReportDirectories ignores folders that only contain logs", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "amazonchat-report-scan-"));
  const reportRoot = path.join(root, "category-reports");
  const folder = path.join(reportRoot, "partial_run");
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, "execution.log"), "started");

  const candidates = scanReportDirectories([
    { rootDir: reportRoot, publicPrefix: "category-reports", reportKind: "category-selection" },
  ]);

  assert.equal(candidates.length, 0);
});
