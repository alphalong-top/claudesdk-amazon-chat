export function isHtmlReport(path: string): boolean {
  return path.toLowerCase().split("?", 1)[0].endsWith(".html");
}

export type ReportPreviewKind = "html" | "markdown" | "code";

export function getPreviewKind(path: string): ReportPreviewKind {
  const cleanPath = path.toLowerCase().split("?", 1)[0];
  if (cleanPath.endsWith(".html")) return "html";
  if (cleanPath.endsWith(".md") || cleanPath.endsWith(".markdown")) return "markdown";
  return "code";
}

export function shouldPreviewInline(path: string): boolean {
  return getPreviewKind(path) === "code";
}

export function getReportOpenUrl(path: string): string {
  const kind = getPreviewKind(path);
  if (kind === "html") return `/${path}`;
  if (kind === "markdown") return `/?report=${encodeURIComponent(path)}`;
  return `/${path}`;
}
