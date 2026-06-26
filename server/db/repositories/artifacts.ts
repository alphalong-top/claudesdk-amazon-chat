import crypto from "node:crypto";
import { and, asc, desc, eq, inArray, notInArray } from "drizzle-orm";
import { db } from "../client.js";
import { artifactFiles, artifacts, evidenceLinks } from "../schema.js";
import type { EvidenceClaim } from "../../reports/evidence.js";
import type { ReportArtifactCandidate } from "../../reports/scan.js";

export interface ArtifactDto {
  id: string;
  conversationId: string | null;
  runId: string | null;
  type: string;
  reportKind: string | null;
  title: string;
  rootDir: string;
  mainPath: string;
  metadata: Record<string, unknown>;
  createdAt: number;
  updatedAt: number;
}

export interface ArtifactFileDto {
  id: string;
  artifactId: string;
  path: string;
  role: string;
  mediaType: string;
  sizeBytes: number;
  createdAt: number;
}

export interface EvidenceLinkDto {
  id: string;
  artifactId: string;
  claimId: string;
  claimText: string;
  claimKind: "source_data" | "computed_metric" | "agent_judgment";
  sourceFilePath: string;
  jsonPath: string | null;
  rowSelector: Record<string, unknown>;
  quote: string | null;
  createdAt: number;
}

const id = () => crypto.randomUUID();
const now = () => new Date();

function toTimestamp(value: Date | number): number {
  return value instanceof Date ? value.getTime() : value;
}

function parseJson(value: string): Record<string, unknown> {
  try {
    return JSON.parse(value || "{}");
  } catch {
    return {};
  }
}

function toArtifactDto(row: typeof artifacts.$inferSelect): ArtifactDto {
  return {
    id: row.id,
    conversationId: row.conversationId,
    runId: row.runId,
    type: row.type,
    reportKind: row.reportKind,
    title: row.title,
    rootDir: row.rootDir,
    mainPath: row.mainPath,
    metadata: parseJson(row.metadataJson),
    createdAt: toTimestamp(row.createdAt),
    updatedAt: toTimestamp(row.updatedAt),
  };
}

function toFileDto(row: typeof artifactFiles.$inferSelect): ArtifactFileDto {
  return {
    id: row.id,
    artifactId: row.artifactId,
    path: row.path,
    role: row.role,
    mediaType: row.mediaType,
    sizeBytes: row.sizeBytes,
    createdAt: toTimestamp(row.createdAt),
  };
}

function toEvidenceDto(row: typeof evidenceLinks.$inferSelect): EvidenceLinkDto {
  return {
    id: row.id,
    artifactId: row.artifactId,
    claimId: row.claimId,
    claimText: row.claimText,
    claimKind: row.claimKind,
    sourceFilePath: row.sourceFilePath,
    jsonPath: row.jsonPath,
    rowSelector: parseJson(row.rowSelectorJson),
    quote: row.quote,
    createdAt: toTimestamp(row.createdAt),
  };
}

export function upsertArtifact(candidate: ReportArtifactCandidate): ArtifactDto {
  const existing = db.select().from(artifacts).where(eq(artifacts.mainPath, candidate.mainPath)).get();
  const artifactId = existing?.id || id();
  const metadataJson = JSON.stringify(candidate.metadata || {});

  if (existing) {
    db.update(artifacts)
      .set({
        type: candidate.type,
        reportKind: candidate.reportKind,
        title: candidate.title,
        rootDir: candidate.rootDir,
        metadataJson,
        updatedAt: now(),
      })
      .where(eq(artifacts.id, artifactId))
      .run();
    db.delete(artifactFiles).where(eq(artifactFiles.artifactId, artifactId)).run();
    db.delete(evidenceLinks).where(eq(evidenceLinks.artifactId, artifactId)).run();
  } else {
    db.insert(artifacts)
      .values({
        id: artifactId,
        conversationId: null,
        runId: null,
        type: candidate.type,
        reportKind: candidate.reportKind,
        title: candidate.title,
        rootDir: candidate.rootDir,
        mainPath: candidate.mainPath,
        metadataJson,
        createdAt: now(),
        updatedAt: now(),
      })
      .run();
  }

  for (const file of candidate.files) {
    db.insert(artifactFiles)
      .values({
        id: id(),
        artifactId,
        path: file.path,
        role: file.role,
        mediaType: file.mediaType,
        sizeBytes: file.sizeBytes,
        createdAt: now(),
      })
      .run();
  }

  const row = db.select().from(artifacts).where(eq(artifacts.id, artifactId)).get();
  if (!row) throw new Error("Artifact not found after upsert");
  return toArtifactDto(row);
}

export function replaceEvidenceLinks(artifactId: string, claims: EvidenceClaim[]): void {
  db.delete(evidenceLinks).where(eq(evidenceLinks.artifactId, artifactId)).run();
  for (const claim of claims) {
    db.insert(evidenceLinks)
      .values({
        id: id(),
        artifactId,
        claimId: claim.claimId,
        claimText: claim.claimText,
        claimKind: claim.claimKind,
        sourceFilePath: claim.sourceFilePath,
        jsonPath: claim.jsonPath,
        rowSelectorJson: JSON.stringify(claim.rowSelector || {}),
        quote: claim.quote,
        createdAt: now(),
      })
      .run();
  }
}

export function listArtifacts(): ArtifactDto[] {
  return db.select().from(artifacts).orderBy(desc(artifacts.updatedAt)).all().map(toArtifactDto);
}

export function bindArtifactsToRun(input: { artifactIds: string[]; conversationId: string; runId: string }): ArtifactDto[] {
  if (input.artifactIds.length === 0) return [];
  db.update(artifacts)
    .set({
      conversationId: input.conversationId,
      runId: input.runId,
      updatedAt: now(),
    })
    .where(inArray(artifacts.id, input.artifactIds))
    .run();

  return db.select()
    .from(artifacts)
    .where(inArray(artifacts.id, input.artifactIds))
    .orderBy(desc(artifacts.updatedAt))
    .all()
    .map(toArtifactDto);
}

export function deleteArtifactsNotIn(rootDirs: string[], mainPaths: string[]): void {
  if (rootDirs.length === 0) return;
  if (mainPaths.length === 0) {
    db.delete(artifacts).where(inArray(artifacts.rootDir, rootDirs)).run();
    return;
  }
  db.delete(artifacts)
    .where(and(inArray(artifacts.rootDir, rootDirs), notInArray(artifacts.mainPath, mainPaths)))
    .run();
}

export function deleteArtifactsForConversation(conversationId: string): void {
  db.delete(artifacts).where(eq(artifacts.conversationId, conversationId)).run();
}

export function getArtifact(id: string): ArtifactDto | null {
  const row = db.select().from(artifacts).where(eq(artifacts.id, id)).get();
  return row ? toArtifactDto(row) : null;
}

export function listArtifactFiles(artifactId: string): ArtifactFileDto[] {
  return db.select().from(artifactFiles).where(eq(artifactFiles.artifactId, artifactId)).orderBy(asc(artifactFiles.role)).all().map(toFileDto);
}

export function listEvidenceLinks(artifactId: string): EvidenceLinkDto[] {
  return db.select().from(evidenceLinks).where(eq(evidenceLinks.artifactId, artifactId)).orderBy(asc(evidenceLinks.createdAt)).all().map(toEvidenceDto);
}
