import express from "express";
import fs from "node:fs";
import path from "node:path";
import { getArtifact, listArtifactFiles, listArtifacts, listEvidenceLinks } from "../db/repositories/artifacts.js";
import { ingestReports } from "../reports/ingest.js";

export const artifactsRouter = express.Router();

const ALLOWED_PREFIXES = [
  "reports",
  "review-analysis-reports",
  "category-reports",
  "keyword-reports",
  "product-research-reports",
];

function safePublicPath(publicPath: string): string | null {
  const normalized = path.posix.normalize(publicPath).replace(/^\/+/, "");
  if (normalized.startsWith("../")) return null;
  if (!ALLOWED_PREFIXES.some((prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`))) return null;
  const diskPath = path.resolve(process.cwd(), normalized);
  if (!diskPath.startsWith(process.cwd())) return null;
  return diskPath;
}

artifactsRouter.get("/", (_req, res) => {
  ingestReports();
  res.json(listArtifacts());
});

artifactsRouter.post("/refresh", (_req, res) => {
  res.json({ artifacts: ingestReports() });
});

artifactsRouter.get("/:id", (req, res) => {
  ingestReports();
  const artifact = getArtifact(req.params.id);
  if (!artifact) return res.status(404).json({ error: "Artifact not found" });
  res.json({
    artifact,
    files: listArtifactFiles(req.params.id),
    evidence: listEvidenceLinks(req.params.id),
  });
});

artifactsRouter.get("/file/*", (req, res) => {
  const publicPath = decodeURIComponent(req.originalUrl.split("/api/artifacts/file/")[1] || "");
  const diskPath = safePublicPath(publicPath);
  if (!diskPath || !fs.existsSync(diskPath)) return res.status(404).json({ error: "File not found" });
  res.type(path.extname(diskPath));
  res.sendFile(diskPath);
});
