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
  const longTitle = '/product-research "helium tank for balloons at home with party kits and accessories" US';
  const rendered = await renderReact(
    <ConversationSidebar
      conversations={[
        conversation("conversation-with-report", longTitle),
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
      reportArrivalActive={true}
    />,
  );
  cleanup = rendered.cleanup;

  const reportButton = rendered.container.querySelector<HTMLButtonElement>(".sidebar-report-button");
  assert.ok(reportButton);
  assert.equal(reportButton.classList.contains("arrival-active"), true);
  assert.equal(rendered.container.querySelector(".sidebar-link"), null);
  assert.equal(rendered.container.querySelector(".conversation-item span")?.getAttribute("title"), longTitle);

  const reportActions = rendered.container.querySelectorAll<HTMLButtonElement>(".conversation-actions [aria-label='报告']");
  assert.equal(reportActions.length, 1);
  const reportAction = reportActions[0];
  assert.equal(reportAction.classList.contains("report-action"), true);
  await click(reportAction);

  assert.deepEqual(opened, ["conversation-with-report"]);
  assert.equal(rendered.container.textContent?.includes("Casual chat"), true);
});
