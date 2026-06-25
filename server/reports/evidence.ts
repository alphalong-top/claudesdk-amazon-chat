import fs from "node:fs";

export type EvidenceClaimKind = "source_data" | "computed_metric" | "agent_judgment";

export interface EvidenceClaim {
  claimId: string;
  claimText: string;
  claimKind: EvidenceClaimKind;
  sourceFilePath: string;
  jsonPath?: string;
  rowSelector: Record<string, unknown>;
  quote?: string;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function claimKind(value: unknown): EvidenceClaimKind {
  if (value === "source_data" || value === "computed_metric" || value === "agent_judgment") return value;
  return "agent_judgment";
}

export function parseEvidenceManifest(filePath: string): EvidenceClaim[] {
  const parsed = JSON.parse(fs.readFileSync(filePath, "utf-8")) as unknown;
  const root = asRecord(parsed);
  const claims = Array.isArray(root.claims) ? root.claims : [];

  return claims.map((claim, index) => {
    const item = asRecord(claim);
    return {
      claimId: String(item.id || item.claimId || `claim-${index + 1}`),
      claimText: String(item.text || item.claimText || ""),
      claimKind: claimKind(item.kind || item.claimKind),
      sourceFilePath: String(item.sourceFilePath || item.source || ""),
      jsonPath: typeof item.jsonPath === "string" ? item.jsonPath : undefined,
      rowSelector: asRecord(item.rowSelector),
      quote: typeof item.quote === "string" ? item.quote : undefined,
    };
  }).filter((claim) => claim.claimText && claim.sourceFilePath);
}
