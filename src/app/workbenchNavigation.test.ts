import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildWorkbenchUrl, parseWorkbenchLocation } from "./workbenchNavigation";

test("parseWorkbenchLocation reads report and settings overlays", () => {
  assert.deepEqual(parseWorkbenchLocation("?workspace=settings"), {
    settingsOpen: true,
    reportWorkspaceOpen: false,
    initialReportPath: null,
  });

  assert.deepEqual(parseWorkbenchLocation("?workspace=reports&open=reports/foo/report.md"), {
    settingsOpen: false,
    reportWorkspaceOpen: true,
    initialReportPath: "reports/foo/report.md",
  });

  assert.deepEqual(parseWorkbenchLocation("?report=reports/foo/report.md"), {
    settingsOpen: false,
    reportWorkspaceOpen: true,
    initialReportPath: "reports/foo/report.md",
  });
});

test("buildWorkbenchUrl preserves open report path and can close overlays", () => {
  assert.equal(
    buildWorkbenchUrl({
      settingsOpen: false,
      reportWorkspaceOpen: true,
      initialReportPath: "reports/foo/report.md",
    }),
    "/?workspace=reports&open=reports%2Ffoo%2Freport.md",
  );

  assert.equal(
    buildWorkbenchUrl({
      settingsOpen: false,
      reportWorkspaceOpen: false,
      initialReportPath: null,
    }),
    "/",
  );
});
