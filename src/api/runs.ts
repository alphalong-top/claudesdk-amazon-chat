import type { RunStatusData } from "../types/workbench";

export interface PersistedRun {
  id: string;
  conversationId: string;
  provider: string;
  model: string;
  reasoningEffort: string | null;
  status: RunStatusData["status"];
  startedAt: number;
  finishedAt: number | null;
  errorMessage: string | null;
}

export async function cancelRun(id: string): Promise<{ run: PersistedRun | null; signalled: boolean }> {
  const res = await fetch(`/api/runs/${id}/cancel`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ reason: "用户已停止本次运行。" }),
  });
  if (!res.ok) throw new Error("Failed to cancel run");
  return res.json();
}
