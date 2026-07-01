export interface ActiveRunHandle {
  cancel(reason?: string): void;
}

const activeRuns = new Map<string, ActiveRunHandle>();

export function registerActiveRun(runId: string, handle: ActiveRunHandle): () => void {
  activeRuns.set(runId, handle);
  return () => {
    if (activeRuns.get(runId) === handle) activeRuns.delete(runId);
  };
}

export function cancelActiveRun(runId: string, reason = "用户已停止本次运行。"): boolean {
  const handle = activeRuns.get(runId);
  if (!handle) return false;
  handle.cancel(reason);
  activeRuns.delete(runId);
  return true;
}

export function hasActiveRun(runId: string): boolean {
  return activeRuns.has(runId);
}
