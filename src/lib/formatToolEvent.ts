export type ToolEventStatus = "running" | "done" | "failed";
export type ToolEventTone = "active" | "muted" | "danger";

export interface ToolEventLike {
  kind: string;
  name: string;
  summary?: string;
}

export function formatToolEventSummary(event: ToolEventLike): string {
  if (event.summary) return event.summary;
  if (event.kind === "mcp" || event.name.includes(".")) {
    const [, tool] = event.name.split(".", 2);
    return `调用 Sorftime：${tool || event.name}`;
  }
  if (event.kind === "bash" || event.name === "Bash") return "执行命令";
  if (event.kind === "web" || event.name === "WebSearch") return "网页搜索";
  if (event.kind === "file" || event.name === "FileChange") return "文件变更";
  return event.name;
}

export function toolEventTone(status: ToolEventStatus): ToolEventTone {
  if (status === "failed") return "danger";
  if (status === "running") return "active";
  return "muted";
}
