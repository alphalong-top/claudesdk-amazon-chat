import crypto from "node:crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "../client.js";
import { runs, toolEvents } from "../schema.js";
import type { ToolEventData, ToolEventKind } from "../../agent-ui/events.js";

export type RunStatus = "running" | "completed" | "failed" | "cancelled";
export type ToolEventStatus = "running" | "done" | "failed";

export interface RunDto {
  id: string;
  conversationId: string;
  provider: string;
  model: string;
  reasoningEffort: string | null;
  status: RunStatus;
  startedAt: number;
  finishedAt: number | null;
  errorMessage: string | null;
}

export interface CreateRunInput {
  conversationId: string;
  provider: string;
  model: string;
  reasoningEffort?: string;
}

export interface CreateToolEventInput extends ToolEventData {
  conversationId: string;
}

export interface FinishRunInput {
  status: Exclude<RunStatus, "running">;
  errorMessage?: string;
}

const id = () => crypto.randomUUID();
const now = () => new Date();

function toTimestamp(value: Date | number | null): number | null {
  if (value === null) return null;
  return value instanceof Date ? value.getTime() : value;
}

function summarizeToolEvent(name: string): string {
  if (name.includes(".")) {
    const [, tool] = name.split(".", 2);
    return `调用 Sorftime：${tool || name}`;
  }
  if (name === "Bash") return "执行命令";
  if (name === "WebSearch") return "执行网页搜索";
  if (name === "FileChange") return "写入或修改文件";
  return name;
}

function parseInputPreview(value: string): unknown {
  try {
    return JSON.parse(value || "{}");
  } catch {
    return {};
  }
}

function toRunDto(row: typeof runs.$inferSelect): RunDto {
  return {
    id: row.id,
    conversationId: row.conversationId,
    provider: row.provider,
    model: row.model,
    reasoningEffort: row.reasoningEffort,
    status: row.status,
    startedAt: toTimestamp(row.startedAt) ?? Date.now(),
    finishedAt: toTimestamp(row.finishedAt),
    errorMessage: row.errorMessage,
  };
}

function toToolEventDto(row: typeof toolEvents.$inferSelect): ToolEventData & { conversationId: string } {
  return {
    id: row.id,
    conversationId: row.conversationId,
    runId: row.runId,
    kind: row.kind as ToolEventKind,
    name: row.name,
    status: row.status,
    summary: summarizeToolEvent(row.name),
    inputPreview: parseInputPreview(row.inputPreviewJson),
    outputPreview: row.outputPreview || undefined,
    startedAt: toTimestamp(row.startedAt) ?? Date.now(),
    finishedAt: toTimestamp(row.finishedAt) || undefined,
  };
}

export function createRun(input: CreateRunInput): RunDto {
  const row = {
    id: id(),
    conversationId: input.conversationId,
    provider: input.provider,
    model: input.model,
    reasoningEffort: input.reasoningEffort || null,
    status: "running" as const,
    startedAt: now(),
    finishedAt: null,
    errorMessage: null,
  };
  db.insert(runs).values(row).run();
  return toRunDto(row);
}

export function getRun(runId: string): RunDto | null {
  const row = db.select().from(runs).where(eq(runs.id, runId)).get();
  return row ? toRunDto(row) : null;
}

export function finishRun(runId: string, input: FinishRunInput): RunDto {
  db.update(runs)
    .set({
      status: input.status,
      finishedAt: now(),
      errorMessage: input.errorMessage,
    })
    .where(eq(runs.id, runId))
    .run();

  const row = db.select().from(runs).where(eq(runs.id, runId)).get();
  if (!row) throw new Error("Run not found");
  return toRunDto(row);
}

export function finishRunIfRunning(runId: string, input: FinishRunInput): RunDto {
  db.update(runs)
    .set({
      status: input.status,
      finishedAt: now(),
      errorMessage: input.errorMessage,
    })
    .where(and(eq(runs.id, runId), eq(runs.status, "running")))
    .run();

  const row = db.select().from(runs).where(eq(runs.id, runId)).get();
  if (!row) throw new Error("Run not found");
  return toRunDto(row);
}

export function cancelRun(runId: string, errorMessage = "用户已停止本次运行。"): RunDto | null {
  const run = getRun(runId);
  if (!run) return null;
  if (run.status !== "running") return run;
  finishRunningToolEvents(runId, "failed");
  return finishRunIfRunning(runId, { status: "cancelled", errorMessage });
}

export function listRunsForConversation(conversationId: string): RunDto[] {
  const rows = db
    .select()
    .from(runs)
    .where(eq(runs.conversationId, conversationId))
    .orderBy(desc(runs.startedAt))
    .all();
  return rows.map(toRunDto);
}

export function getLatestRunForConversation(conversationId: string): RunDto | null {
  return listRunsForConversation(conversationId)[0] || null;
}

export function createToolEvent(input: CreateToolEventInput): ToolEventData & { conversationId: string } {
  const startedAt = new Date(input.startedAt);
  const finishedAt = input.finishedAt ? new Date(input.finishedAt) : null;
  const row = {
    id: input.id,
    runId: input.runId,
    conversationId: input.conversationId,
    name: input.name,
    kind: input.kind,
    status: input.status,
    inputPreviewJson: JSON.stringify(input.inputPreview || {}),
    outputPreview: input.outputPreview || null,
    startedAt,
    finishedAt,
  };
  db.insert(toolEvents).values(row).run();
  return { ...toToolEventDto(row), summary: input.summary };
}

export function finishToolEvent(
  toolEventId: string,
  input: { status: Exclude<ToolEventStatus, "running">; outputPreview?: string },
): void {
  db.update(toolEvents)
    .set({
      status: input.status,
      outputPreview: input.outputPreview,
      finishedAt: now(),
    })
    .where(eq(toolEvents.id, toolEventId))
    .run();
}

export function finishRunningToolEvents(runId: string, status: Exclude<ToolEventStatus, "running">): void {
  for (const event of listToolEvents(runId)) {
    if (event.status === "running") finishToolEvent(event.id, { status });
  }
}

export function listToolEvents(runId: string): Array<ToolEventData & { conversationId: string }> {
  const rows = db
    .select()
    .from(toolEvents)
    .where(eq(toolEvents.runId, runId))
    .orderBy(asc(toolEvents.startedAt))
    .all();
  return rows.map(toToolEventDto);
}
