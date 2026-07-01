import { upsertMessage } from "../db/repositories/conversations.js";
import { bindArtifactsToRun } from "../db/repositories/artifacts.js";
import { ingestReports } from "../reports/ingest.js";
import type { ReportRoot } from "../reports/scan.js";
import { redactSecretText } from "../security/crypto.js";

type UnknownRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function reportSnapshot(roots?: ReportRoot[]): Map<string, number> {
  return new Map(ingestReports(roots).map((artifact) => [artifact.mainPath, artifact.updatedAt]));
}

export function bindRunArtifacts(input: { before: Map<string, number>; conversationId: string; runId: string; roots?: ReportRoot[] }) {
  const after = ingestReports(input.roots);
  const changedArtifactIds = after
    .filter((artifact) => !input.before.has(artifact.mainPath))
    .map((artifact) => artifact.id);

  return bindArtifactsToRun({
    artifactIds: changedArtifactIds,
    conversationId: input.conversationId,
    runId: input.runId,
  });
}

export function persistAssistantMessage(input: { messageId: string; conversationId: string; runId: string; content: string }) {
  const content = input.content.trim();
  if (!content) return null;
  return upsertMessage({
    id: input.messageId,
    conversationId: input.conversationId,
    role: "assistant",
    content,
    metadata: { runId: input.runId },
  });
}

export function appendAssistantEventText(existing: string, next: string): string {
  const current = existing.trimEnd();
  const incoming = next.trim();
  if (!incoming) return current;
  if (!current) return incoming;
  if (current.endsWith("\n\n")) return `${current}${incoming}`;
  return `${current}\n\n${incoming}`;
}

export function appendAssistantStreamText(existing: string, next: string, mode: "full" | "delta" = "full"): string {
  if (mode === "delta") return `${existing}${next}`;
  return appendAssistantEventText(existing, next);
}

export function splitAssistantTextForDisplay(text: string): string[] {
  const chunks: string[] = [];
  const normalized = text.replace(/\r\n/g, "\n");
  let index = 0;

  while (index < normalized.length) {
    const remaining = normalized.slice(index);
    const matches = [
      remaining.search(/\n{2,}/),
      remaining.search(/[。！？.!?]\s+/),
      remaining.search(/\n/),
    ].filter((value) => value >= 0 && value <= 96);
    const size = matches.length ? Math.min(...matches) + 1 : Math.min(72, remaining.length);
    chunks.push(remaining.slice(0, size));
    index += size;
  }

  return chunks.filter(Boolean);
}

export function extractAgentErrorDetail(error: unknown): string {
  if (error instanceof Error) return redactSecretText(error.message).trim();
  if (typeof error === "string") return redactSecretText(error).trim();
  if (isRecord(error) && typeof error.message === "string") return redactSecretText(error.message).trim();
  return redactSecretText(String(error)).trim();
}

export function formatAgentRunError(error: unknown): string {
  const detail = extractAgentErrorDetail(error);
  return detail ? `Agent run failed\n${detail}` : "Agent run failed";
}
