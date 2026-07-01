import { strict as assert } from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

test("right rail lets reports consume remaining space below compact timeline", () => {
  const css = fs.readFileSync(path.resolve(process.cwd(), "src/styles/theme.css"), "utf8");
  const rightRailRule = css.match(/\.right-rail\s*\{[^}]+\}/)?.[0] || "";
  const expandedTimelineRule = css.match(/\.tool-timeline\.is-expanded\s*\{[^}]+\}/)?.[0] || "";

  assert.match(rightRailRule, /grid-template-rows:\s*auto minmax\(0,\s*1fr\)/);
  assert.doesNotMatch(rightRailRule, /42vh/);
  assert.match(expandedTimelineRule, /max-height:\s*min\(360px,\s*42vh\)/);
});
