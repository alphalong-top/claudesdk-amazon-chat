import { strict as assert } from "node:assert";
import { test } from "node:test";
import { parseKeywordResearchCommandText, validateWorkflowCommandText } from "./command-validation.js";

test("accepts all supported workflow slash commands with valid parameters", () => {
  assert.equal(validateWorkflowCommandText("/amazon-analyse B000RHMWBQ US"), null);
  assert.equal(validateWorkflowCommandText("/review-analysis B000RHMWBQ US"), null);
  assert.equal(validateWorkflowCommandText("/keyword-research B000RHMWBQ US"), null);
  assert.equal(validateWorkflowCommandText("/category-selection helium tank for balloons US --limit 50"), null);
  assert.equal(validateWorkflowCommandText('/product-research "helium tank for balloons" US'), null);
});

test("accepts product research and category terms without quotes when site is clear", () => {
  assert.equal(validateWorkflowCommandText("/product-research helium tank for balloons US"), null);
  assert.equal(validateWorkflowCommandText("/category-selection helium tank for balloons US"), null);
});

test("parses keyword research command for direct workflow runner", () => {
  assert.deepEqual(parseKeywordResearchCommandText("/keyword-research b001iv3pr0 us"), {
    command: "/keyword-research",
    asin: "B001IV3PR0",
    site: "US",
  });
  assert.equal(parseKeywordResearchCommandText("/product-research helium tank US"), null);
  assert.equal(parseKeywordResearchCommandText("/keyword-research 请输入ASIN US"), null);
});

test("returns usage when slash command parameters are missing or placeholders are unchanged", () => {
  const keywordError = validateWorkflowCommandText("/keyword-research 请输入ASIN US");
  assert.equal(keywordError?.status, 400);
  assert.equal(keywordError?.usage, "/keyword-research {ASIN} {site}");
  assert.match(keywordError?.error || "", /正确用法/);

  const productError = validateWorkflowCommandText('/product-research "请输入关键词" US');
  assert.equal(productError?.usage, '/product-research "{keyword}" {site}');
});

test("returns usage for unsupported sites and invalid category limit", () => {
  assert.equal(
    validateWorkflowCommandText("/review-analysis B000RHMWBQ CN")?.usage,
    "/review-analysis {ASIN} {site}",
  );

  const limitError = validateWorkflowCommandText("/category-selection helium tank US --limit many");
  assert.equal(limitError?.usage, "/category-selection {category-or-nodeId} {site} --limit N");
  assert.match(limitError?.error || "", /limit/);
});

test("returns the available workflow list for unknown slash commands", () => {
  const error = validateWorkflowCommandText("/unknown-workflow foo");

  assert.equal(error?.status, 400);
  assert.match(error?.error || "", /未知命令/);
  assert.match(error?.error || "", /\/product-research/);
  assert.match(error?.error || "", /\/amazon-analyse/);
});
