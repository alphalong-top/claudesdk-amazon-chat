import fs from "node:fs";
import path from "node:path";
import { deleteArtifactsNotIn, upsertArtifact, replaceEvidenceLinks, type ArtifactDto } from "../db/repositories/artifacts.js";
import { parseEvidenceManifest } from "./evidence.js";
import { scanReportDirectories, type ReportRoot } from "./scan.js";

export const DEFAULT_REPORT_ROOTS: ReportRoot[] = [
  { rootDir: path.resolve(process.cwd(), "reports"), publicPrefix: "reports", reportKind: "general" },
  { rootDir: path.resolve(process.cwd(), "review-analysis-reports"), publicPrefix: "review-analysis-reports", reportKind: "review-analysis" },
  { rootDir: path.resolve(process.cwd(), "category-reports"), publicPrefix: "category-reports", reportKind: "category-selection" },
  { rootDir: path.resolve(process.cwd(), "keyword-reports"), publicPrefix: "keyword-reports", reportKind: "keyword-research" },
  { rootDir: path.resolve(process.cwd(), "product-research-reports"), publicPrefix: "product-research-reports", reportKind: "product-research" },
];

function publicToDiskPath(publicPath: string): string {
  return path.resolve(process.cwd(), publicPath);
}

export function ingestReports(roots: ReportRoot[] = DEFAULT_REPORT_ROOTS): ArtifactDto[] {
  const artifacts: ArtifactDto[] = [];
  const candidates = scanReportDirectories(roots);
  deleteArtifactsNotIn(roots.map((root) => root.publicPrefix), candidates.map((candidate) => candidate.mainPath));
  for (const candidate of candidates) {
    const artifact = upsertArtifact(candidate);
    const evidenceFile = candidate.files.find((file) => file.role === "evidence");
    if (evidenceFile) {
      const diskPath = publicToDiskPath(evidenceFile.path);
      if (fs.existsSync(diskPath)) replaceEvidenceLinks(artifact.id, parseEvidenceManifest(diskPath));
    }
    artifacts.push(artifact);
  }
  return artifacts;
}
