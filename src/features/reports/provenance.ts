export type ProvenanceKind = "source_data" | "computed_metric" | "agent_judgment";
export type ProvenanceTone = "source" | "computed" | "judgment";

export function provenanceLabel(kind: ProvenanceKind): string {
  if (kind === "source_data") return "数据源";
  if (kind === "computed_metric") return "脚本统计";
  return "AI 判断";
}

export function provenanceTone(kind: ProvenanceKind): ProvenanceTone {
  if (kind === "source_data") return "source";
  if (kind === "computed_metric") return "computed";
  return "judgment";
}
