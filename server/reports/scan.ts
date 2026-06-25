import fs from "node:fs";
import path from "node:path";

export type ArtifactFileRole = "main" | "dashboard" | "data" | "raw" | "evidence" | "attachment";
export type ArtifactType = "report" | "dashboard" | "data" | "source" | "csv" | "log" | "other";

export interface ReportRoot {
  rootDir: string;
  publicPrefix: string;
  reportKind: string;
}

export interface ReportFileCandidate {
  path: string;
  role: ArtifactFileRole;
  mediaType: string;
  sizeBytes: number;
}

export interface ReportArtifactCandidate {
  title: string;
  type: ArtifactType;
  reportKind: string;
  rootDir: string;
  mainPath: string;
  metadata: Record<string, unknown>;
  files: ReportFileCandidate[];
}

const HIDDEN_DIRS = new Set(["archive", ".git", "__pycache__"]);

function mediaType(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".md")) return "text/markdown";
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html";
  if (lower.endsWith(".json")) return "application/json";
  if (lower.endsWith(".csv")) return "text/csv";
  if (lower.endsWith(".log") || lower.endsWith(".txt")) return "text/plain";
  return "application/octet-stream";
}

function roleFor(filePath: string, fileName: string, relativeFromFolder: string): ArtifactFileRole {
  const lowerName = fileName.toLowerCase();
  const lowerRel = relativeFromFolder.toLowerCase();
  if (lowerName === "report.md" || lowerName.endsWith("_report.md")) return "main";
  if (lowerName === "dashboard.html" || lowerName.endsWith("_dashboard.html")) return "dashboard";
  if (lowerName === "data.json" || lowerName.endsWith(".csv")) return "data";
  if (lowerName === "evidence.json") return "evidence";
  if (lowerRel.startsWith("raw/")) return "raw";
  if (lowerName.endsWith(".json")) return "data";
  return "attachment";
}

function toPublicPath(rootDir: string, publicPrefix: string, filePath: string): string {
  const relative = path.relative(rootDir, filePath).replace(/\\/g, "/");
  return path.posix.join(publicPrefix, relative);
}

function collectFiles(folder: string): string[] {
  const output: string[] = [];
  for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory() && HIDDEN_DIRS.has(entry.name)) continue;
    const fullPath = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      output.push(...collectFiles(fullPath));
    } else {
      output.push(fullPath);
    }
  }
  return output.sort((a, b) => a.localeCompare(b));
}

function chooseMainFile(files: ReportFileCandidate[]): ReportFileCandidate | null {
  const readable = files.filter((file) => file.role !== "attachment" || file.mediaType !== "text/plain");
  return (
    readable.find((file) => file.role === "main") ||
    readable.find((file) => file.role === "dashboard") ||
    readable.find((file) => file.role === "data") ||
    readable.find((file) => file.role === "raw") ||
    null
  );
}

function sortFiles(files: ReportFileCandidate[]): ReportFileCandidate[] {
  const priority: Record<ArtifactFileRole, number> = {
    main: 0,
    dashboard: 1,
    data: 2,
    evidence: 3,
    raw: 4,
    attachment: 5,
  };
  return [...files].sort((a, b) => priority[a.role] - priority[b.role] || a.path.localeCompare(b.path));
}

function scanFolder(root: ReportRoot, folder: string): ReportArtifactCandidate | null {
  const diskFiles = collectFiles(folder);
  if (diskFiles.length === 0) return null;

  const files = sortFiles(diskFiles.map((filePath) => {
    const relativeFromFolder = path.relative(folder, filePath).replace(/\\/g, "/");
    const stat = fs.statSync(filePath);
    return {
      path: toPublicPath(root.rootDir, root.publicPrefix, filePath),
      role: roleFor(filePath, path.basename(filePath), relativeFromFolder),
      mediaType: mediaType(filePath),
      sizeBytes: stat.size,
    };
  }));

  const main = chooseMainFile(files);
  if (!main) return null;

  return {
    title: path.basename(folder),
    type: main.role === "dashboard" ? "dashboard" : "report",
    reportKind: root.reportKind,
    rootDir: root.publicPrefix,
    mainPath: main.path,
    metadata: {
      folder: toPublicPath(root.rootDir, root.publicPrefix, folder),
      fileCount: files.length,
    },
    files,
  };
}

export function scanReportDirectories(roots: ReportRoot[]): ReportArtifactCandidate[] {
  const candidates: ReportArtifactCandidate[] = [];
  for (const root of roots) {
    if (!fs.existsSync(root.rootDir)) continue;
    for (const entry of fs.readdirSync(root.rootDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || HIDDEN_DIRS.has(entry.name)) continue;
      const candidate = scanFolder(root, path.join(root.rootDir, entry.name));
      if (candidate) candidates.push(candidate);
    }
  }
  return candidates.sort((a, b) => b.mainPath.localeCompare(a.mainPath));
}
