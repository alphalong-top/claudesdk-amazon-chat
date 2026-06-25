import { strict as assert } from "node:assert";
import { afterEach, beforeEach, test } from "node:test";
import React from "react";
import { ChatWorkspace } from "./ChatWorkspace";
import { click, input, keyDown, renderReact, setupDom } from "../../test/domTestUtils";

let cleanup: (() => void) | null = null;

beforeEach(() => {
  setupDom();
});

afterEach(() => {
  cleanup?.();
  cleanup = null;
});

test("workflow cards fill the composer without sending a message", async () => {
  const sent: string[] = [];
  const rendered = await renderReact(
    <ChatWorkspace messages={[]} status="ready" onSend={(text) => { sent.push(text); }} onStop={() => undefined} />,
  );
  cleanup = rendered.cleanup;

  const productResearchCard = Array.from(rendered.container.querySelectorAll("button"))
    .find((button) => button.textContent?.includes("产品深度调研"));
  assert.ok(productResearchCard);

  await click(productResearchCard);

  const textarea = rendered.container.querySelector("textarea");
  assert.ok(textarea);
  assert.equal(textarea.value, '/product-research "请输入关键词" US');
  assert.deepEqual(sent, []);
});

test("slash command menu fills the selected command before submit", async () => {
  const sent: string[] = [];
  const rendered = await renderReact(
    <ChatWorkspace messages={[]} status="ready" onSend={(text) => { sent.push(text); }} onStop={() => undefined} />,
  );
  cleanup = rendered.cleanup;

  const textarea = rendered.container.querySelector("textarea");
  assert.ok(textarea);
  await input(textarea, "/review");

  const option = Array.from(rendered.container.querySelectorAll("[role='option']"))
    .find((node) => node.textContent?.includes("/review-analysis"));
  assert.ok(option);
  await click(option);

  assert.equal(textarea.value, "/review-analysis 请输入ASIN US");
  assert.deepEqual(sent, []);

  await keyDown(textarea, "Enter");
  assert.deepEqual(sent, ["/review-analysis 请输入ASIN US"]);
});
