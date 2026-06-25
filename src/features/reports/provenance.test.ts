import { strict as assert } from "node:assert";
import { test } from "node:test";
import { provenanceLabel, provenanceTone } from "./provenance";

test("provenance labels distinguish source, computed metrics, and AI judgments", () => {
  assert.equal(provenanceLabel("source_data"), "数据源");
  assert.equal(provenanceLabel("computed_metric"), "脚本统计");
  assert.equal(provenanceLabel("agent_judgment"), "AI 判断");
});

test("AI judgment provenance receives strongest tone", () => {
  assert.equal(provenanceTone("agent_judgment"), "judgment");
  assert.equal(provenanceTone("source_data"), "source");
});
