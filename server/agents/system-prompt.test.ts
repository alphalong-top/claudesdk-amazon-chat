import { strict as assert } from "node:assert";
import { test } from "node:test";
import { buildCodexWebAgentPrompt } from "./codex-agent.js";
import { AMAZON_CHAT_SYSTEM_PROMPT } from "./system-prompt.js";

test("web agent prompt hides local development workflow internals", () => {
  const prompt = buildCodexWebAgentPrompt("这个产品关键词怎么找？");

  assert.match(prompt, /不要提及或声称会使用 Trellis/);
  assert.match(prompt, /Superpowers planning/);
  assert.match(prompt, /本地开发工作流/);
  assert.doesNotMatch(prompt, /Codex skills 目录/);
  assert.doesNotMatch(prompt, /\.agents\/skills/);
  assert.doesNotMatch(prompt, /\.claude\/skills/);
  assert.doesNotMatch(prompt, /工作目录：/);
  assert.doesNotMatch(prompt, /\.mcp\.json/);
  assert.doesNotMatch(prompt, /\.codex\/config\.toml/);
});

test("web agent prompt gates consultation versus report execution", () => {
  assert.match(AMAZON_CHAT_SYSTEM_PROMPT, /咨询模式与执行模式/);
  assert.match(AMAZON_CHAT_SYSTEM_PROMPT, /咨询模式下只能问澄清问题/);
  assert.match(AMAZON_CHAT_SYSTEM_PROMPT, /不要运行脚本、不要创建报告目录/);
  assert.match(AMAZON_CHAT_SYSTEM_PROMPT, /只有在用户明确要求“开始\/执行\/生成报告\/跑调研”/);
  assert.match(AMAZON_CHAT_SYSTEM_PROMPT, /自然语言已经明确要求生成报告且参数足够/);
});

test("web agent prompt routes keyword consultation away from product research", () => {
  assert.match(AMAZON_CHAT_SYSTEM_PROMPT, /关键词意图路由/);
  assert.match(AMAZON_CHAT_SYSTEM_PROMPT, /ASIN 反查关键词/);
  assert.match(AMAZON_CHAT_SYSTEM_PROMPT, /默认属于关键词咨询，不是 product-research/);
  assert.match(AMAZON_CHAT_SYSTEM_PROMPT, /keyword-research 语义和 keyword-reports\//);
  assert.match(AMAZON_CHAT_SYSTEM_PROMPT, /产品机会、市场容量、竞品\/VOC、壁垒、选品决策/);
});
