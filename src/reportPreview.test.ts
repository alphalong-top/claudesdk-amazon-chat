import { strict as assert } from "node:assert";
import { getPreviewKind, getReportOpenUrl, isHtmlReport, shouldPreviewInline } from "./reportPreview";

assert.equal(isHtmlReport("reports/product/dashboard.html"), true);
assert.equal(isHtmlReport("reports/product/report.md"), false);
assert.equal(isHtmlReport("reports/product/data.json"), false);

assert.equal(shouldPreviewInline("reports/product/dashboard.html"), false);
assert.equal(shouldPreviewInline("reports/product/report.md"), false);
assert.equal(shouldPreviewInline("reports/product/data.json"), true);

assert.equal(getPreviewKind("reports/product/dashboard.html"), "html");
assert.equal(getPreviewKind("reports/product/report.md"), "markdown");
assert.equal(getPreviewKind("reports/product/data.json"), "code");

assert.equal(getReportOpenUrl("reports/product/dashboard.html"), "/reports/product/dashboard.html");
assert.equal(getReportOpenUrl("reports/product/report.md"), "/?report=reports%2Fproduct%2Freport.md");

console.log("reportPreview tests passed");
