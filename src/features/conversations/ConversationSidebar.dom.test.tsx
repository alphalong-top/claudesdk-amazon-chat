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

test("sidebar keeps one global report entry and adds report action to each conversation", async () => {
  const opened: string[] = [];
  const rendered = await renderReact(
    <ConversationSidebar
      conversations={[conversation("conversation-1", "Helium tanks")]}
      activeId={null}
      onSelect={() => undefined}
      onCreate={() => undefined}
      onDelete={() => undefined}
      onRename={() => undefined}
      onArchive={() => undefined}
      onOpenReports={() => opened.push("global")}
      onOpenConversationReports={(id) => opened.push(id)}
      currentReportCount={0}
    />,
  );
  cleanup = rendered.cleanup;

  assert.equal(rendered.container.querySelectorAll(".sidebar-report-button").length, 1);
  assert.equal(rendered.container.querySelector(".sidebar-link"), null);

  const reportAction = rendered.container.querySelector<HTMLButtonElement>(".conversation-actions [aria-label='报告']");
  assert.ok(reportAction);
  await click(reportAction);

  assert.deepEqual(opened, ["conversation-1"]);
});
