import type { UIMessage } from "ai";

export interface ToolEventData {
  id: string;
  runId: string;
  kind: "bash" | "mcp" | "web" | "file" | "system" | "artifact";
  name: string;
  status: "running" | "done" | "failed";
  summary: string;
  inputPreview?: unknown;
  outputPreview?: string;
  startedAt: number;
  finishedAt?: number;
}

export interface RunStatusData {
  runId: string;
  status: "running" | "completed" | "failed" | "cancelled";
  provider: string;
  model: string;
  reasoningEffort?: string;
  durationMs?: number;
  error?: string;
}

export interface ChatExecutionSelection {
  model: string;
  reasoningEffort: string;
}

export interface ChatExecutionOptions {
  models: string[];
  reasoningEfforts: Array<{ value: string; label: string }>;
}

export interface ArtifactCreatedData {
  artifactId: string;
  title: string;
  path: string;
  type: string;
}

export type WorkbenchDataParts = {
  "run-status": RunStatusData;
  "tool-event": ToolEventData;
  "artifact-created": ArtifactCreatedData;
};

export type WorkbenchMessage = UIMessage<unknown, WorkbenchDataParts>;
