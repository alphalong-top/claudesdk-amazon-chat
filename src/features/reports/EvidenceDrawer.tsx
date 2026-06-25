import type { EvidenceLink } from "../../api/reports";
import { provenanceLabel, provenanceTone } from "./provenance";

export function EvidenceDrawer({
  evidence,
  onOpenSource,
}: {
  evidence: EvidenceLink[];
  onOpenSource: (path: string, jsonPath: string | null) => void;
}) {
  return (
    <section className="evidence-drawer">
      <div className="section-heading">
        <span>证据链</span>
        <span>{evidence.length}</span>
      </div>
      {evidence.length === 0 ? (
        <div className="evidence-empty">
          <strong>暂无结构化证据</strong>
          <p>已有报告仍可查看源数据文件。后续生成的报告会把 VOC、壁垒评估、评分和决策写入 evidence.json。</p>
        </div>
      ) : (
        <div className="evidence-list">
          {evidence.map((item) => (
            <button key={item.id} type="button" className="evidence-card" onClick={() => onOpenSource(item.sourceFilePath, item.jsonPath)}>
              <span className={`provenance-badge ${provenanceTone(item.claimKind)}`}>{provenanceLabel(item.claimKind)}</span>
              <strong>{item.claimText}</strong>
              {item.quote ? <small>{item.quote}</small> : null}
              <em>{item.sourceFilePath}{item.jsonPath ? ` · ${item.jsonPath}` : ""}</em>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
