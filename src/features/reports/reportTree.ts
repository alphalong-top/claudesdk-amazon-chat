import type { ReportFile } from "../../types";

export type ReportKind = "markdown" | "html" | "json" | "csv" | "other";

export interface FlatReportFile {
  name: string;
  path: string;
  group: string;
  kind: ReportKind;
}

function reportKind(path: string): ReportKind {
  const lower = path.toLowerCase();
  if (lower.endsWith(".md")) return "markdown";
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "html";
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".csv")) return "csv";
  return "other";
}

function walk(node: ReportFile, group: string, output: FlatReportFile[]) {
  if (node.type === "file") {
    output.push({ name: node.name, path: node.path, group, kind: reportKind(node.path) });
    return;
  }

  const nextGroup = group || node.name;
  for (const child of node.children || []) walk(child, nextGroup, output);
}

export function flattenReportTree(tree: ReportFile[]): FlatReportFile[] {
  const output: FlatReportFile[] = [];
  for (const node of tree) walk(node, node.type === "directory" ? node.name : "", output);
  return output;
}

export function primaryReportFiles(files: FlatReportFile[]): FlatReportFile[] {
  const preferred = files.filter((file) => file.kind === "markdown" || file.kind === "html");
  return preferred.length ? preferred : files;
}
