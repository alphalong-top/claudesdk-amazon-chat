import type { ReportFile } from "../types";

export async function listReportFiles(): Promise<ReportFile[]> {
  const res = await fetch("/api/reports");
  if (!res.ok) throw new Error("Failed to load reports");
  return res.json();
}
