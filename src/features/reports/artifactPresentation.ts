import type { ArtifactFile, ArtifactSummary } from "../../api/reports";

export type FileRoleCounts = Record<ArtifactFile["role"], number>;

const ROLE_ORDER: ArtifactFile["role"][] = ["main", "dashboard", "data", "raw", "evidence", "attachment"];

function cleanGeneratedTitle(value: string): string {
  return value
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_-](20\d{6}|\d{8})[_-]?\d{0,6}$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function artifactTitle(artifact: ArtifactSummary): string {
  const cleaned = cleanGeneratedTitle(artifact.title || artifact.mainPath.split("/").pop() || "未命名报告");
  return cleaned || "未命名报告";
}

export function artifactFolderLabel(artifact: ArtifactSummary): string {
  const parts = artifact.mainPath.split("/").filter(Boolean);
  const root = artifact.rootDir || parts[0] || "reports";
  const folder = parts.length > 2 ? parts[1] : artifact.metadata.folder;
  return typeof folder === "string" && folder && folder !== root ? `${root} / ${folder.split("/").pop()}` : root;
}

export function formatArtifactTime(artifact: ArtifactSummary): string {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(artifact.updatedAt || artifact.createdAt);
}

export function fileRoleSummary(files: ArtifactFile[]): FileRoleCounts {
  const counts = Object.fromEntries(ROLE_ORDER.map((role) => [role, 0])) as FileRoleCounts;
  for (const file of files) counts[file.role] += 1;
  return counts;
}

export function roleCountLabel(counts: FileRoleCounts): string {
  const parts = [
    counts.main ? `报告 ${counts.main}` : "",
    counts.dashboard ? `看板 ${counts.dashboard}` : "",
    counts.data ? `数据 ${counts.data}` : "",
    counts.raw ? `原始 ${counts.raw}` : "",
    counts.evidence ? `证据 ${counts.evidence}` : "",
  ].filter(Boolean);
  return parts.join(" · ") || "无可读文件";
}
