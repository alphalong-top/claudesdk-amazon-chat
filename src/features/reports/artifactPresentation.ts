import type { ArtifactFile, ArtifactSummary } from "../../api/reports";

export type FileRoleCounts = Record<ArtifactFile["role"], number>;

const ROLE_ORDER: ArtifactFile["role"][] = ["main", "dashboard", "data", "raw", "evidence", "attachment"];
const ROOT_LABELS: Record<string, string> = {
  reports: "通用报告",
  "review-analysis-reports": "评论分析",
  "category-reports": "品类选品",
  "keyword-reports": "关键词调研",
  "product-research-reports": "产品深度调研",
};

const KIND_LABELS: Record<string, string> = {
  general: "通用报告",
  "review-analysis": "评论分析",
  "category-selection": "品类选品",
  "keyword-research": "关键词调研",
  "product-research": "产品深度调研",
};

const KIND_DESCRIPTIONS: Record<string, string> = {
  general: "智能体生成的通用调研报告。",
  "review-analysis": "围绕 ASIN 评论，整理痛点、退货原因、改进机会和客服回复方向。",
  "category-selection": "从品类或类目出发，汇总市场规模、竞争烈度、进入壁垒和五维评分。",
  "keyword-research": "基于 ASIN 扩展关键词，并按品牌、材质、场景、属性等维度分类。",
  "product-research": "围绕关键词做选品机会、竞品 VOC、进入壁垒、评分和最终决策。",
};

function cleanGeneratedTitle(value: string): string {
  return value
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[_-](20\d{6}|\d{8})[_-]?\d{0,6}$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function titleFromKnownPattern(value: string): string | null {
  const match = value.match(/^(?:product[_-]research|category[_-]selection|keyword[_-]research|review[_-]analysis|amazon[_-]analyse)[_-](.+?)[_-]([A-Z]{2})(?:[_-]\d{8}(?:[_-]\d{6})?)?$/i);
  if (!match) return null;
  return `${match[1].replace(/[_-]+/g, " ")} · ${match[2].toUpperCase()}`;
}

function titleFromDatedRunFolder(value: string): string | null {
  const match = value.match(/^(.+?)[_-]([A-Z]{2})[_-](20\d{6})(?:[_-]\d{6})?$/i);
  if (!match) return null;
  return `${match[1].replace(/[_-]+/g, " ")} · ${match[2].toUpperCase()}`;
}

function runDatePartsFromArtifact(artifact: ArtifactSummary): RegExpMatchArray | null {
  const text = `${artifact.title} ${artifact.mainPath}`;
  return text.match(/(20\d{2})(\d{2})(\d{2})(?:[_-]?(\d{2})(\d{2})(\d{2}))?/);
}

function runDateFromArtifact(artifact: ArtifactSummary): string | null {
  const match = runDatePartsFromArtifact(artifact);
  if (!match) return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function metadataNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function artifactTitle(artifact: ArtifactSummary): string {
  const raw = artifact.title || artifact.mainPath.split("/").pop() || "未命名报告";
  const patterned = titleFromKnownPattern(raw) || titleFromDatedRunFolder(raw);
  if (patterned) return patterned;
  const cleaned = cleanGeneratedTitle(raw);
  return cleaned || "未命名报告";
}

export function artifactFolderLabel(artifact: ArtifactSummary): string {
  const parts = artifact.mainPath.split("/").filter(Boolean);
  const root = artifact.rootDir || parts[0] || "reports";
  const folder = parts.length > 2 ? parts[1] : artifact.metadata.folder;
  const rootLabel = ROOT_LABELS[root] || root;
  return typeof folder === "string" && folder && folder !== root ? `${rootLabel} / ${folder.split("/").pop()}` : rootLabel;
}

export function artifactFolderName(artifact: ArtifactSummary): string {
  const parts = artifact.mainPath.split("/").filter(Boolean);
  const folder = parts.length > 2 ? parts[1] : artifact.metadata.folder;
  if (typeof folder === "string" && folder) return folder.split("/").filter(Boolean).pop() || folder;
  return artifact.title || artifact.mainPath;
}

export function artifactKindLabel(artifact: ArtifactSummary): string {
  return KIND_LABELS[artifact.reportKind || ""] || ROOT_LABELS[artifact.rootDir] || artifact.reportKind || artifact.type;
}

export function artifactKindDescription(artifact: ArtifactSummary): string {
  return KIND_DESCRIPTIONS[artifact.reportKind || ""] || "报告、看板、源数据和证据链会按同一次调研产物组织在一起。";
}

export function artifactPackageSummary(artifact: ArtifactSummary): string {
  const parts = [artifactKindLabel(artifact)];
  const runDate = runDateFromArtifact(artifact);
  const fileCount = metadataNumber(artifact.metadata.fileCount);
  if (runDate) parts.push(runDate);
  if (fileCount !== null) parts.push(`${fileCount} 个文件`);
  return parts.join(" · ");
}

export function artifactRunDateLabel(artifact: ArtifactSummary): string {
  const match = runDatePartsFromArtifact(artifact);
  if (!match) return formatArtifactTime(artifact);
  const date = `${match[1]}-${match[2]}-${match[3]}`;
  if (match[4] && match[5]) return `${date} ${match[4]}:${match[5]}`;
  return date;
}

export function artifactFileCountLabel(artifact: ArtifactSummary): string {
  const fileCount = metadataNumber(artifact.metadata.fileCount);
  return fileCount === null ? "文件数未知" : `${fileCount} 个文件`;
}

export function artifactRunTimestamp(artifact: ArtifactSummary): number | null {
  const match = runDatePartsFromArtifact(artifact);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4] || "00");
  const minute = Number(match[5] || "00");
  const second = Number(match[6] || "00");
  return Date.UTC(year, month - 1, day, hour, minute, second);
}

export function compareArtifactsByRunTime(a: ArtifactSummary, b: ArtifactSummary): number {
  const aRun = artifactRunTimestamp(a);
  const bRun = artifactRunTimestamp(b);
  const aTime = aRun ?? a.updatedAt ?? a.createdAt;
  const bTime = bRun ?? b.updatedAt ?? b.createdAt;
  if (aTime !== bTime) return bTime - aTime;
  return (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt);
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

export function fileDisplayName(file: ArtifactFile): string {
  const name = file.path.split("/").pop() || file.path;
  if (file.role === "main") return "主报告";
  if (file.role === "dashboard") return "交互看板";
  if (file.role === "evidence") return "证据链索引";
  if (file.role === "raw") return `原始数据 · ${name}`;
  if (file.role === "data") {
    if (name === "data.json") return "结构化源数据";
    if (name === "scores.json") return "评分明细";
    if (name === "top_products.json") return "Top 产品数据";
    return `数据文件 · ${name}`;
  }
  return name;
}

export function filePurpose(file: ArtifactFile): string {
  if (file.role === "main") return "给人阅读的最终报告，包含结论、分析过程和建议。";
  if (file.role === "dashboard") return "HTML 看板或可视化产物，适合快速浏览结构化结果。";
  if (file.role === "evidence") return "把报告里的结论映射到数据源、脚本统计或 AI 判断。";
  if (file.role === "raw") return "工作流采集或中间处理产生的原始数据。";
  if (file.role === "data") return "报告生成时使用的结构化数据、评分或 CSV 明细。";
  return "本次调研生成的附属文件。";
}

export function evidenceStatusLabel(evidenceCount: number, hasSourceFiles: boolean): string {
  if (evidenceCount > 0) return `已接入 ${evidenceCount} 条源证据`;
  if (hasSourceFiles) return "旧报告或未生成 evidence.json";
  return "暂无源数据文件";
}
