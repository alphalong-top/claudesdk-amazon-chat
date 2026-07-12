export interface ArtifactSummary {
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

export interface ArtifactFile {
  id: string;
  artifactId: string;
  path: string;
  role: "main" | "dashboard" | "data" | "raw" | "evidence" | "attachment";
  mediaType: string;
  sizeBytes: number;
  createdAt: number;
}

export interface EvidenceLink {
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

export interface ArtifactDetail {
  artifact: ArtifactSummary;
  files: ArtifactFile[];
  evidence: EvidenceLink[];
}

export async function listArtifacts(): Promise<ArtifactSummary[]> {
  const res = await fetch("/api/artifacts");
  if (!res.ok) throw new Error("Failed to load artifacts");
  return res.json();
}

export async function refreshArtifacts(): Promise<ArtifactSummary[]> {
  const res = await fetch("/api/artifacts/refresh", { method: "POST" });
  if (!res.ok) throw new Error("Failed to refresh artifacts");
  const payload = await res.json() as { artifacts: ArtifactSummary[] };
  return payload.artifacts;
}

export async function getArtifact(id: string): Promise<ArtifactDetail> {
  const res = await fetch(`/api/artifacts/${id}`);
  if (!res.ok) throw new Error("Failed to load artifact");
  return res.json();
}

export async function readArtifactFile(path: string): Promise<string> {
  const res = await fetch(`/api/artifacts/file/${encodeURIComponent(path)}`);
  if (!res.ok) throw new Error("Failed to load artifact file");
  return res.text();
}
