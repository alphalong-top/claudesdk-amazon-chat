import { strict as assert } from "node:assert";
import { afterEach, beforeEach, test } from "node:test";
import React from "react";
import { click, renderReact, setupDom } from "../../test/domTestUtils";
import { ConversationSidebar } from "./ConversationSidebar";

let cleanup: (() => void) | null = null;

beforeEach(() => {
  setupDom();
});

afterEach(() => {
  cleanup?.();
  cleanup = null;
});

function conversation(id: string, title: string) {
  return {
    id,
    title,
    status: "active" as const,
    createdAt: Date.parse("2026-06-26T10:00:00Z"),
    updatedAt: Date.parse("2026-06-26T10:10:00Z"),
  };
}

test("sidebar shows report actions only for conversations with reports", async () => {
  const opened: string[] = [];
  const rendered = await renderReact(
    <ConversationSidebar
      conversations={[
        conversation("conversation-with-report", "Helium tanks"),
        conversation("conversation-without-report", "Casual chat"),
      ]}
      activeId={null}
      onSelect={() => undefined}
      onCreate={() => undefined}
      onDelete={() => undefined}
      onRename={() => undefined}
      onArchive={() => undefined}
      onOpenReports={() => opened.push("global")}
      onOpenConversationReports={(id) => opened.push(id)}
      reportConversationIds={new Set(["conversation-with-report"])}
      currentReportCount={0}
    />,
  );
  cleanup = rendered.cleanup;

  assert.equal(rendered.container.querySelectorAll(".sidebar-report-button").length, 1);
  assert.equal(rendered.container.querySelector(".sidebar-link"), null);

  const reportActions = rendered.container.querySelectorAll<HTMLButtonElement>(".conversation-actions [aria-label='报告']");
  assert.equal(reportActions.length, 1);
  const reportAction = reportActions[0];
  await click(reportAction);

  assert.deepEqual(opened, ["conversation-with-report"]);
  assert.equal(rendered.container.textContent?.includes("Casual chat"), true);
});
