import { strict as assert } from "node:assert";
import { test } from "node:test";
import { lookupJsonPath } from "./jsonPath";

test("lookupJsonPath reads simple object paths", () => {
  assert.deepEqual(lookupJsonPath({ decision: { score: 62 } }, "$.decision.score"), 62);
});

test("lookupJsonPath reads array indices", () => {
  assert.deepEqual(lookupJsonPath({ items: [{ asin: "A1" }] }, "$.items[0].asin"), "A1");
});
