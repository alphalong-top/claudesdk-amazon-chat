export type ToolEventKind = "bash" | "mcp" | "web" | "file" | "system" | "artifact";

export interface ToolEventData {
  id: string;
  runId: string;
  kind: ToolEventKind;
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

export interface ArtifactCreatedData {
  artifactId: string;
  title: string;
  path: string;
  type: string;
}
