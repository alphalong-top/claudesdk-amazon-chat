import { strict as assert } from "node:assert";
import { test } from "node:test";
import { shouldShowSettingsLink } from "./chatErrors";

test("shows settings link only for configuration errors", () => {
  assert.equal(shouldShowSettingsLink("请先在系统配置中保存前端专用 AI API Key。"), true);
  assert.equal(shouldShowSettingsLink("请先在系统配置中保存 Sorftime MCP Key。"), true);
  assert.equal(shouldShowSettingsLink("ASIN 参数不正确。正确用法：/keyword-research {ASIN} {site}。"), false);
});
