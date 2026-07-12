import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { createToolEvent, finishRunIfRunning, finishRunningToolEvents, finishToolEvent, type RunDto } from "../db/repositories/runs.js";
import { redactSecretText } from "../security/crypto.js";
import type { RuntimeConfig } from "../settings/runtime-config.js";
import type { ReportRoot } from "../reports/scan.js";
import type { ToolEventData, RunStatusData } from "./events.js";
import type { KeywordResearchCommand } from "./command-validation.js";
import { registerActiveRun } from "./active-runs.js";
import {
  appendAssistantEventText,
  bindRunArtifacts,
  extractAgentErrorDetail,
  persistAssistantMessage,
} from "./chat-run-helpers.js";

const REQUIRED_CATEGORIES = [
  "NEGATIVE",
  "BRAND",
  "MATERIAL",
  "SCENARIO",
  "ATTRIBUTE",
  "FUNCTION",
  "CORE",
  "OTHER",
] as const;

export type KeywordCategory = typeof REQUIRED_CATEGORIES[number];
export type KeywordClassification = Record<KeywordCategory, string[]>;

export interface ProcessSpec {
  command: string;
  args: string[];
  cwd?: string;
  env?: NodeJS.ProcessEnv;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface ProcessResult {
  exitCode: number | null;
  stdout: string;
  stderr: string;
}

export type ProcessRunner = (
  spec: ProcessSpec,
  hooks?: { onStdout?: (chunk: string) => void; onStderr?: (chunk: string) => void },
) => Promise<ProcessResult>;

export type LlmClassifier = (input: {
  prompt: string;
  runtimeConfig: RuntimeConfig;
  redact: (value: string) => string;
  signal?: AbortSignal;
}) => Promise<KeywordClassification>;

export type KeywordWorkflowRunnerEvent =
  | { type: "assistant"; delta: string; fullText: string }
  | { type: "tool-event"; data: ToolEventData }
  | { type: "run-status"; data: RunStatusData }
  | { type: "error"; errorText: string };

export interface KeywordWorkflowRunnerDeps {
  runProcess?: ProcessRunner;
  classifyWithLlm?: LlmClassifier;
}

export interface KeywordWorkflowRunnerInput {
  command: KeywordResearchCommand;
  conversationId: string;
  run: RunDto;
  assistantMessageId: string;
  runtimeConfig: RuntimeConfig;
  artifactsBeforeRun: Map<string, number>;
  reportRoots?: ReportRoot[];
  onEvent?: (event: KeywordWorkflowRunnerEvent) => void | Promise<void>;
  deps?: KeywordWorkflowRunnerDeps;
}

interface LlmMarkers {
  promptFile: string;
  outputFile: string;
}

interface ToolEventStartInput {
  name: string;
  kind: ToolEventData["kind"];
  summary: string;
  inputPreview?: unknown;
}

export class WorkflowCancelledError extends Error {
  constructor(message = "用户已停止本次运行。") {
    super(message);
    this.name = "WorkflowCancelledError";
  }
}

function createId() {
  return crypto.randomUUID();
}

function toPublicPath(diskPath: string): string {
  return path.relative(process.cwd(), diskPath).replace(/\\/g, "/");
}

function normalizeSorftimeMcpUrl(value: string): string {
  const trimmed = value.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://mcp.sorftime.com?key=${trimmed}`;
}

function writeTemporaryMcpConfig(sorftimeMcpKey: string): string {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "amazonchat-mcp-"));
  const configPath = path.join(tempDir, ".mcp.json");
  fs.writeFileSync(
    configPath,
    JSON.stringify({
      mcpServers: {
        sorftime: {
          url: normalizeSorftimeMcpUrl(sorftimeMcpKey),
        },
      },
    }),
    { encoding: "utf8", mode: 0o600 },
  );
  return tempDir;
}

function createRuntimeRedactor(runtimeConfig: RuntimeConfig): (value: string) => string {
  const secrets = [runtimeConfig.providerApiKey, runtimeConfig.sorftimeMcpKey]
    .filter((value): value is string => !!value && value.length > 0);
  return (value: string) => {
    let redacted = redactSecretText(value);
    for (const secret of secrets) {
      redacted = redacted.split(secret).join("[REDACTED]");
    }
    return redacted;
  };
}

export function defaultProcessRunner(
  spec: ProcessSpec,
  hooks: { onStdout?: (chunk: string) => void; onStderr?: (chunk: string) => void } = {},
): Promise<ProcessResult> {
  return new Promise((resolve, reject) => {
    if (spec.signal?.aborted) {
      reject(new WorkflowCancelledError(String(spec.signal.reason || "用户已停止本次运行。")));
      return;
    }

    const child = spawn(spec.command, spec.args, {
      cwd: spec.cwd,
      env: spec.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    let cancelled = false;
    let closed = false;
    let killTimer: NodeJS.Timeout | null = null;
    const timeout = spec.timeoutMs
      ? setTimeout(() => {
        timedOut = true;
        child.kill("SIGTERM");
      }, spec.timeoutMs)
      : null;
    const abort = () => {
      cancelled = true;
      child.kill("SIGTERM");
      killTimer = setTimeout(() => {
        if (!closed) child.kill("SIGKILL");
      }, 5000);
    };
    spec.signal?.addEventListener("abort", abort, { once: true });

    child.stdout.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      stdout += text;
      hooks.onStdout?.(text);
    });
    child.stderr.on("data", (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      stderr += text;
      hooks.onStderr?.(text);
    });
    child.on("error", (error) => {
      if (timeout) clearTimeout(timeout);
      if (killTimer) clearTimeout(killTimer);
      spec.signal?.removeEventListener("abort", abort);
      reject(error);
    });
    child.on("close", (exitCode) => {
      closed = true;
      if (timeout) clearTimeout(timeout);
      if (killTimer) clearTimeout(killTimer);
      spec.signal?.removeEventListener("abort", abort);
      if (cancelled || spec.signal?.aborted) {
        reject(new WorkflowCancelledError(String(spec.signal?.reason || "用户已停止本次运行。")));
        return;
      }
      if (timedOut) {
        reject(new Error(`Workflow process timed out after ${spec.timeoutMs}ms`));
        return;
      }
      resolve({ exitCode, stdout, stderr });
    });
  });
}

function parseLlmMarkers(stdout: string): LlmMarkers | null {
  if (!stdout.includes("LLM_CLASSIFICATION_NEEDED")) return null;
  const promptFile = stdout.match(/>>> PROMPT_FILE:\s*(.+?)\s*<<</)?.[1]?.trim();
  const outputFile = stdout.match(/>>> OUTPUT_FILE:\s*(.+?)\s*<<</)?.[1]?.trim();
  if (!promptFile || !outputFile) return null;
  return { promptFile, outputFile };
}

function parseOutputDir(stdout: string, markers: LlmMarkers | null): string | null {
  const reportDir = stdout.match(/报告位置:\s*(.+)$/m)?.[1]?.trim();
  if (reportDir) return reportDir;
  const outputDir = stdout.match(/输出目录:\s*(.+)$/m)?.[1]?.trim();
  if (outputDir) return outputDir;
  if (markers?.outputFile) return path.dirname(markers.outputFile);
  return null;
}

function outputTail(result: ProcessResult, redact: (value: string) => string): string {
  const text = `${result.stdout}\n${result.stderr}`.trim();
  return redact(text.slice(-2000));
}

function extractJsonObjectText(text: string): string {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}

export function normalizeKeywordClassification(value: unknown): KeywordClassification {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("LLM classification response is not a JSON object");
  }
  const record = value as Record<string, unknown>;
  const normalized = {} as KeywordClassification;
  for (const category of REQUIRED_CATEGORIES) {
    const items = record[category];
    if (!Array.isArray(items)) {
      throw new Error(`LLM classification response missing ${category} array`);
    }
    normalized[category] = items
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter(Boolean);
  }
  return normalized;
}

export function parseKeywordClassificationJson(text: string): KeywordClassification {
  return normalizeKeywordClassification(JSON.parse(extractJsonObjectText(text)));
}

function apiUrl(baseUrl: string | undefined, defaultBase: string, apiPath: string): string {
  const base = (baseUrl || defaultBase).replace(/\/+$/, "");
  if (base.endsWith("/v1")) return `${base}${apiPath}`;
  return `${base}/v1${apiPath}`;
}

async function readJsonResponse(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!response.ok) {
    throw new Error(text || `HTTP ${response.status}`);
  }
  return JSON.parse(text) as unknown;
}

function readOpenAiMessageText(payload: unknown): string {
  const choices = (payload as { choices?: Array<{ message?: { content?: unknown } }> }).choices;
  const content = choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  throw new Error("OpenAI-compatible response did not include message content");
}

async function callOpenAiCompatibleJson(input: {
  prompt: string;
  runtimeConfig: RuntimeConfig;
  signal?: AbortSignal;
}): Promise<string> {
  const url = apiUrl(input.runtimeConfig.baseUrl, "https://api.openai.com/v1", "/chat/completions");
  const body = {
    model: input.runtimeConfig.model,
    reasoning_effort: input.runtimeConfig.reasoningEffort,
    messages: [
      {
        role: "system",
        content: "You classify Amazon keywords. Return only strict JSON matching the requested schema. Do not include markdown.",
      },
      { role: "user", content: input.prompt },
    ],
    response_format: { type: "json_object" },
  };
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${input.runtimeConfig.providerApiKey}`,
  };

  try {
    return readOpenAiMessageText(await readJsonResponse(await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: input.signal,
    })));
  } catch (error) {
    if (input.signal?.aborted) throw new WorkflowCancelledError(String(input.signal.reason || "用户已停止本次运行。"));
    const retryBody = { ...body, response_format: undefined };
    return readOpenAiMessageText(await readJsonResponse(await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(retryBody),
      signal: input.signal,
    })));
  }
}

function readClaudeMessageText(payload: unknown): string {
  const content = (payload as { content?: Array<{ type?: string; text?: string }> }).content;
  const text = content?.filter((part) => part.type === "text" && part.text).map((part) => part.text).join("\n");
  if (text) return text;
  throw new Error("Claude response did not include text content");
}

async function callClaudeJson(input: {
  prompt: string;
  runtimeConfig: RuntimeConfig;
  signal?: AbortSignal;
}): Promise<string> {
  const url = apiUrl(input.runtimeConfig.baseUrl, "https://api.anthropic.com", "/messages");
  const payload = await readJsonResponse(await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": input.runtimeConfig.providerApiKey || "",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: input.runtimeConfig.model,
      max_tokens: 16000,
      system: "You classify Amazon keywords. Return only strict JSON matching the requested schema. Do not include markdown.",
      messages: [{ role: "user", content: input.prompt }],
    }),
    signal: input.signal,
  }));
  return readClaudeMessageText(payload);
}

export async function defaultLlmClassifier(input: {
  prompt: string;
  runtimeConfig: RuntimeConfig;
  redact: (value: string) => string;
  signal?: AbortSignal;
}): Promise<KeywordClassification> {
  try {
    if (input.signal?.aborted) throw new WorkflowCancelledError(String(input.signal.reason || "用户已停止本次运行。"));
    const text = input.runtimeConfig.provider === "claude"
      ? await callClaudeJson(input)
      : await callOpenAiCompatibleJson(input);
    return parseKeywordClassificationJson(text);
  } catch (error) {
    throw new Error(input.redact(extractAgentErrorDetail(error)));
  }
}

export async function runKeywordResearchWorkflow(input: KeywordWorkflowRunnerInput): Promise<RunStatusData> {
  const startedAt = Date.now();
  const runProcess = input.deps?.runProcess || defaultProcessRunner;
  const classifyWithLlm = input.deps?.classifyWithLlm || defaultLlmClassifier;
  const redact = createRuntimeRedactor(input.runtimeConfig);
  const keywordWorkflowScript = path.join(process.cwd(), ".agents/skills/keyword-research/scripts/workflow.py");
  const regenerateReportsScript = path.join(process.cwd(), ".agents/skills/keyword-research/scripts/regenerate_reports.py");
  let assistantText = "";
  let tempMcpDir: string | null = null;
  const abortController = new AbortController();
  const unregisterActiveRun = registerActiveRun(input.run.id, {
    cancel: (reason) => abortController.abort(reason || "用户已停止本次运行。"),
  });

  async function emit(event: KeywordWorkflowRunnerEvent) {
    try {
      await input.onEvent?.(event);
    } catch {
      // Streaming clients can disconnect; the durable run continues through SQLite.
    }
  }

  async function say(text: string) {
    const previous = assistantText;
    assistantText = appendAssistantEventText(assistantText, text);
    persistAssistantMessage({
      messageId: input.assistantMessageId,
      conversationId: input.conversationId,
      runId: input.run.id,
      content: assistantText,
    });
    await emit({ type: "assistant", delta: assistantText.slice(previous.length), fullText: assistantText });
  }

  async function startTool(tool: ToolEventStartInput): Promise<ToolEventData> {
    const data = createToolEvent({
      id: createId(),
      runId: input.run.id,
      conversationId: input.conversationId,
      kind: tool.kind,
      name: tool.name,
      status: "running",
      summary: tool.summary,
      inputPreview: tool.inputPreview,
      startedAt: Date.now(),
    });
    await emit({ type: "tool-event", data });
    return data;
  }

  async function finishTool(
    event: ToolEventData,
    status: Exclude<ToolEventData["status"], "running">,
    outputPreview?: string,
  ) {
    finishToolEvent(event.id, { status, outputPreview });
    await emit({
      type: "tool-event",
      data: {
        ...event,
        status,
        outputPreview,
        finishedAt: Date.now(),
      },
    });
  }

  async function finish(status: Exclude<RunStatusData["status"], "running">, error?: string): Promise<RunStatusData> {
    const finished = finishRunIfRunning(input.run.id, { status, errorMessage: error });
    const data: RunStatusData = {
      runId: finished.id,
      status: finished.status,
      provider: input.runtimeConfig.provider,
      model: input.runtimeConfig.model,
      reasoningEffort: input.runtimeConfig.reasoningEffort,
      durationMs: (finished.finishedAt || Date.now()) - startedAt,
      error: finished.errorMessage || undefined,
    };
    await emit({ type: "run-status", data });
    return data;
  }

  const runStatus: RunStatusData = {
    runId: input.run.id,
    status: "running",
    provider: input.runtimeConfig.provider,
    model: input.runtimeConfig.model,
    reasoningEffort: input.runtimeConfig.reasoningEffort,
  };
  await emit({ type: "run-status", data: runStatus });

  try {
    tempMcpDir = writeTemporaryMcpConfig(input.runtimeConfig.sorftimeMcpKey || "");
    await say(`已接收 ${input.command.asin} (${input.command.site}) 的关键词反查任务。我会直接运行关键词工作流，完成 Sorftime 数据采集后用已配置的 AI 模型做 8 维度关键词分类，并生成本次会话的关键词报告。`);

    const collectTool = await startTool({
      name: "keyword-research.collect",
      kind: "system",
      summary: "采集关键词数据",
      inputPreview: {
        workflow: "keyword-research",
        asin: input.command.asin,
        site: input.command.site,
      },
    });

    const workflowOutputSeen = { text: "" };
    const emitWorkflowProgress = (chunk: string) => {
      workflowOutputSeen.text += chunk;
      const text = workflowOutputSeen.text;
      if (text.includes("步骤 1/4") && !text.includes("__AMZCHAT_PROGRESS_COLLECT__")) {
        workflowOutputSeen.text += "__AMZCHAT_PROGRESS_COLLECT__";
        void say("正在采集产品流量词、竞品词和类目词。").catch(() => undefined);
      }
      if (text.includes("LLM_CLASSIFICATION_NEEDED") && !text.includes("__AMZCHAT_PROGRESS_LLM__")) {
        workflowOutputSeen.text += "__AMZCHAT_PROGRESS_LLM__";
        void say("关键词数据已采集，下一步进行 AI 分类并重生成报告。").catch(() => undefined);
      }
    };

    const workflowResult = await runProcess(
      {
        command: "python3",
        args: [
          "-u",
          keywordWorkflowScript,
          input.command.asin,
          input.command.site,
          "--claude-code-env",
        ],
        cwd: tempMcpDir,
        env: {
          ...process.env,
          PYTHONUNBUFFERED: "1",
          SORFTIME_MCP_KEY: input.runtimeConfig.sorftimeMcpKey,
        },
        timeoutMs: 30 * 60 * 1000,
        signal: abortController.signal,
      },
      { onStdout: emitWorkflowProgress },
    );

    const markers = parseLlmMarkers(workflowResult.stdout);
    const outputDir = parseOutputDir(workflowResult.stdout, markers);
    if (workflowResult.exitCode !== 0) {
      await finishTool(collectTool, "failed", outputTail(workflowResult, redact));
      const error = outputTail(workflowResult, redact) || "关键词工作流执行失败。";
      await say(`关键词数据采集失败，未生成可用报告。\n\n${error}`);
      await emit({ type: "error", errorText: error });
      return finish("failed", error);
    }

    await finishTool(collectTool, "done", outputDir ? `输出目录：${toPublicPath(outputDir)}` : "数据采集完成");

    if (!outputDir) {
      const error = "关键词工作流完成但没有返回报告目录。";
      await say(error);
      await emit({ type: "error", errorText: error });
      return finish("failed", error);
    }

    if (markers) {
      const classifyTool = await startTool({
        name: "keyword-research.llm-classification",
        kind: "system",
        summary: "AI 关键词分类",
        inputPreview: {
          categories: REQUIRED_CATEGORIES,
          asin: input.command.asin,
          site: input.command.site,
        },
      });
      const prompt = fs.readFileSync(markers.promptFile, "utf8");
      const classification = await classifyWithLlm({ prompt, runtimeConfig: input.runtimeConfig, redact, signal: abortController.signal });
      fs.writeFileSync(markers.outputFile, `${JSON.stringify(classification, null, 2)}\n`, "utf8");
      await finishTool(classifyTool, "done", `已写入 ${path.basename(markers.outputFile)}`);
      await say("AI 分类已完成，正在用分类结果重生成 Markdown 报告、CSV、Dashboard 和 evidence.json。");

      const regenerateTool = await startTool({
        name: "keyword-research.regenerate-reports",
        kind: "system",
        summary: "重生成报告与证据链",
        inputPreview: {
          outputDir: toPublicPath(outputDir),
        },
      });
      const regenerateResult = await runProcess({
        command: "python3",
        args: [
          "-u",
          regenerateReportsScript,
          "--dir",
          outputDir,
        ],
        cwd: process.cwd(),
        env: {
          ...process.env,
          PYTHONUNBUFFERED: "1",
        },
        timeoutMs: 10 * 60 * 1000,
        signal: abortController.signal,
      });
      if (regenerateResult.exitCode !== 0) {
        await finishTool(regenerateTool, "failed", outputTail(regenerateResult, redact));
        const error = outputTail(regenerateResult, redact) || "关键词报告重生成失败。";
        await say(`AI 分类已生成，但报告重生成失败。\n\n${error}`);
        await emit({ type: "error", errorText: error });
        return finish("failed", error);
      }
      await finishTool(regenerateTool, "done", "报告、CSV、Dashboard 和 evidence.json 已更新");
    } else {
      await say("工作流未请求新的 AI 分类；我会绑定脚本已生成的关键词报告。");
    }

    const artifacts = bindRunArtifacts({
      before: input.artifactsBeforeRun,
      conversationId: input.conversationId,
      runId: input.run.id,
      roots: input.reportRoots,
    });
    const reportPath = artifacts[0]?.mainPath || toPublicPath(outputDir);
    await say(`完成。关键词报告已生成并绑定到本次会话。\n\n报告位置：${reportPath}`);
    return finish("completed");
  } catch (error) {
    if (error instanceof WorkflowCancelledError || abortController.signal.aborted) {
      const reason = redact(extractAgentErrorDetail(error)) || "用户已停止本次运行。";
      finishRunningToolEvents(input.run.id, "failed");
      await say(reason);
      return finish("cancelled", reason);
    }
    const errorDetail = redact(extractAgentErrorDetail(error)) || "关键词工作流执行失败。";
    finishRunningToolEvents(input.run.id, "failed");
    await say(`关键词工作流执行失败。\n\n${errorDetail}`);
    await emit({ type: "error", errorText: errorDetail });
    return finish("failed", errorDetail);
  } finally {
    unregisterActiveRun();
    if (tempMcpDir) {
      try {
        fs.rmSync(tempMcpDir, { recursive: true, force: true });
      } catch {
        // Best effort cleanup of transient MCP config.
      }
    }
  }
}
