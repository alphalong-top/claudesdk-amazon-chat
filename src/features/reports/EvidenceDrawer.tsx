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
          <p>这通常表示该报告是在证据链规范完成前生成的。仍可查看源数据文件，但结论暂时不能一键跳到具体源字段。</p>
          <p>新的报告需要生成 evidence.json，VOC、壁垒评估、评分和决策才会按 数据源 / 脚本统计 / AI 判断 标注。</p>
        </div>
      ) : (
        <div className="evidence-list">
          {evidence.map((item) => (
            <button key={item.id} type="button" className="evidence-card" onClick={() => onOpenSource(item.sourceFilePath, item.jsonPath)}>
              <span className={`provenance-badge ${provenanceTone(item.claimKind)}`}>{provenanceLabel(item.claimKind)}</span>
              <strong>{item.claimText}</strong>
              {item.quote ? <small>{item.quote}</small> : null}
              <em>源：{item.sourceFilePath}{item.jsonPath ? ` · ${item.jsonPath}` : ""}</em>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
