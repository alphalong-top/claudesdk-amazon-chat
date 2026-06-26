import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildWorkbenchUrl, parseWorkbenchLocation } from "./workbenchNavigation";

test("parseWorkbenchLocation reads report and settings overlays", () => {
  assert.deepEqual(parseWorkbenchLocation("?workspace=settings"), {
    settingsOpen: true,
    reportWorkspaceOpen: false,
    initialReportPath: null,
    conversationId: null,
  });

  assert.deepEqual(parseWorkbenchLocation("?workspace=reports&open=reports/foo/report.md"), {
    settingsOpen: false,
    reportWorkspaceOpen: true,
    initialReportPath: "reports/foo/report.md",
    conversationId: null,
  });

  assert.deepEqual(parseWorkbenchLocation("?report=reports/foo/report.md"), {
    settingsOpen: false,
    reportWorkspaceOpen: true,
    initialReportPath: "reports/foo/report.md",
    conversationId: null,
  });

  assert.deepEqual(parseWorkbenchLocation("?conversation=conversation-1"), {
    settingsOpen: false,
    reportWorkspaceOpen: false,
    initialReportPath: null,
    conversationId: "conversation-1",
  });
});

test("buildWorkbenchUrl preserves active conversation with overlays and can close to draft", () => {
  assert.equal(
    buildWorkbenchUrl({
      settingsOpen: false,
      reportWorkspaceOpen: true,
      initialReportPath: "reports/foo/report.md",
      conversationId: "conversation-1",
    }),
    "/?conversation=conversation-1&workspace=reports&open=reports%2Ffoo%2Freport.md",
  );

  assert.equal(
    buildWorkbenchUrl({
      settingsOpen: false,
      reportWorkspaceOpen: false,
      initialReportPath: null,
      conversationId: "conversation-1",
    }),
    "/?conversation=conversation-1",
  );

  assert.equal(
    buildWorkbenchUrl({
      settingsOpen: false,
      reportWorkspaceOpen: false,
      initialReportPath: null,
      conversationId: null,
    }),
    "/",
  );
});
