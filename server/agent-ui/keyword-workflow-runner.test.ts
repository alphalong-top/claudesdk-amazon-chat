import { strict as assert } from "node:assert";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { createConversation, getConversation } from "../db/repositories/conversations.js";
import { createRun, getLatestRunForConversation, listToolEvents } from "../db/repositories/runs.js";
import { listArtifacts } from "../db/repositories/artifacts.js";
import { runMigrations } from "../db/migrate.js";
import {
  defaultLlmClassifier,
  normalizeKeywordClassification,
  parseKeywordClassificationJson,
  runKeywordResearchWorkflow,
  type ProcessRunner,
} from "./keyword-workflow-runner.js";

runMigrations();

test("OpenAI keyword classification forwards the selected reasoning effort", async () => {
  const previousFetch = globalThis.fetch;
  let requestBody: Record<string, unknown> | null = null;
  globalThis.fetch = async (_input, init) => {
    requestBody = JSON.parse(String(init?.body || "{}")) as Record<string, unknown>;
    return Response.json({
      choices: [{
        message: {
          content: JSON.stringify({
            NEGATIVE: [], BRAND: [], MATERIAL: [], SCENARIO: [],
            ATTRIBUTE: [], FUNCTION: [], CORE: ["helium tank"], OTHER: [],
          }),
        },
      }],
    });
  };

  try {
    await defaultLlmClassifier({
      prompt: "classify",
      runtimeConfig: {
        provider: "codex",
        model: "gpt-5.6-terra",
        reasoningEffort: "xhigh",
        providerApiKey: "test-key",
      },
      redact: (value) => value,
    });
    assert.equal(requestBody?.model, "gpt-5.6-terra");
    assert.equal(requestBody?.reasoning_effort, "xhigh");
  } finally {
    globalThis.fetch = previousFetch;
  }
});

test("parses and validates strict keyword classification JSON", () => {
  const parsed = parseKeywordClassificationJson(`\`\`\`json
{
  "NEGATIVE": [],
  "BRAND": ["brand"],
  "MATERIAL": [],
  "SCENARIO": [],
  "ATTRIBUTE": [],
  "FUNCTION": [],
  "CORE": ["core term"],
  "OTHER": []
}
\`\`\``);

  assert.deepEqual(parsed.BRAND, ["brand"]);
  assert.deepEqual(parsed.CORE, ["core term"]);
  assert.throws(() => normalizeKeywordClassification({ CORE: [] }), /NEGATIVE/);
});

test("keyword workflow runner records progress, writes LLM classification, and binds artifacts", async () => {
  const previousCwd = process.cwd();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "amazonchat-keyword-runner-"));
  const calls: string[] = [];

  try {
    process.chdir(root);
    const conversation = createConversation({ title: "Keyword direct runner" });
    const run = createRun({ conversationId: conversation.id, provider: "codex", model: "gpt-5.4" });
    const outputDir = path.join(root, "keyword-reports", "B001IV3PR0_US_20260701_010203");
    const promptFile = path.join(outputDir, "classification_prompt.txt");
    const outputFile = path.join(outputDir, "categorized_result.json");

    const fakeProcessRunner: ProcessRunner = async (spec, hooks) => {
      calls.push(spec.args.join(" "));
      if (spec.args.some((arg) => arg.endsWith("workflow.py"))) {
        fs.mkdirSync(outputDir, { recursive: true });
        fs.writeFileSync(promptFile, "classify these keywords", "utf8");
        hooks?.onStdout?.("步骤 1/4: 采集关键词数据\n");
        hooks?.onStdout?.(">>> LLM_CLASSIFICATION_NEEDED <<<\n");
        return {
          exitCode: 0,
          stdout: [
            `输出目录: ${outputDir}`,
            ">>> LLM_CLASSIFICATION_NEEDED <<<",
            `>>> PROMPT_FILE: ${promptFile} <<<`,
            `>>> OUTPUT_FILE: ${outputFile} <<<`,
            `报告位置: ${outputDir}`,
          ].join("\n"),
          stderr: "",
        };
      }

      if (spec.args.some((arg) => arg.endsWith("regenerate_reports.py"))) {
        fs.writeFileSync(path.join(outputDir, "report.md"), "# Keyword Report\n\nAI 判断：关键词分类完成。", "utf8");
        fs.writeFileSync(path.join(outputDir, "dashboard.html"), "<h1>Dashboard</h1>", "utf8");
        fs.writeFileSync(path.join(outputDir, "keywords.csv"), "keyword\nhi float\n", "utf8");
        return { exitCode: 0, stdout: "✓ 所有报告生成完成!", stderr: "" };
      }

      return { exitCode: 1, stdout: "", stderr: "unexpected command" };
    };

    const events: string[] = [];
    const finalStatus = await runKeywordResearchWorkflow({
      command: { command: "/keyword-research", asin: "B001IV3PR0", site: "US" },
      conversationId: conversation.id,
      run,
      assistantMessageId: `assistant-keyword-runner-${crypto.randomUUID()}`,
      runtimeConfig: {
        provider: "codex",
        model: "gpt-5.4",
        providerApiKey: "sk-test-provider",
        sorftimeMcpKey: "test-sorftime-key",
      },
      artifactsBeforeRun: new Map(),
      reportRoots: [{ rootDir: path.join(root, "keyword-reports"), publicPrefix: "keyword-reports", reportKind: "keyword-research" }],
      onEvent: (event) => {
        events.push(event.type);
      },
      deps: {
        runProcess: fakeProcessRunner,
        classifyWithLlm: async ({ prompt }) => {
          assert.equal(prompt, "classify these keywords");
          return {
            NEGATIVE: [],
            BRAND: [],
            MATERIAL: [],
            SCENARIO: [],
            ATTRIBUTE: [],
            FUNCTION: [],
            CORE: ["hi float"],
            OTHER: [],
          };
        },
      },
    });

    assert.equal(finalStatus.status, "completed");
    assert.equal(fs.existsSync(outputFile), true);
    assert.match(fs.readFileSync(outputFile, "utf8"), /hi float/);
    assert.equal(calls.some((call) => call.includes("workflow.py")), true);
    assert.equal(calls.some((call) => call.includes("regenerate_reports.py")), true);
    assert.equal(events.includes("assistant"), true);
    assert.equal(events.includes("tool-event"), true);
    assert.equal(events.includes("run-status"), true);

    const latestRun = getLatestRunForConversation(conversation.id);
    assert.equal(latestRun?.status, "completed");
    assert.ok(listToolEvents(run.id).some((event) => event.name === "keyword-research.llm-classification" && event.status === "done"));

    const detail = getConversation(conversation.id);
    assert.equal(detail?.messages.length, 1);
    assert.equal(detail?.messages[0]?.metadata.runId, run.id);
    assert.match(detail?.messages[0]?.content || "", /关键词报告已生成/);

    const artifact = listArtifacts().find((item) => item.mainPath === "keyword-reports/B001IV3PR0_US_20260701_010203/report.md");
    assert.ok(artifact);
    assert.equal(artifact.conversationId, conversation.id);
    assert.equal(artifact.runId, run.id);
    assert.equal(artifact.reportKind, "keyword-research");
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(root, { recursive: true, force: true });
  }
});
