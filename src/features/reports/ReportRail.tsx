import type { ArtifactSummary } from "../../api/reports";
import { artifactFolderLabel, artifactKindLabel, artifactTitle, formatArtifactTime } from "./artifactPresentation";

export function ReportRail({
  files,
  onOpen,
  onRefresh,
}: {
  files: ArtifactSummary[];
  onOpen: (path: string) => void;
  onRefresh: () => void;
}) {
  return (
    <section className="report-rail">
      <div className="section-heading">
        <span>报告与产物</span>
        <button type="button" onClick={onRefresh}>刷新</button>
      </div>
      <div className="report-list">
        {files.length === 0 ? (
          <p className="empty-note">分析完成后，报告会自动出现在这里。</p>
        ) : (
          files.slice(0, 12).map((artifact) => (
            <button key={artifact.id} type="button" className="report-row" onClick={() => onOpen(artifact.mainPath)}>
              <span className="report-kind">{artifactKindLabel(artifact).slice(0, 2)}</span>
              <span className="report-main">
                <span className="report-name">{artifactTitle(artifact)}</span>
                <span className="report-group">{artifactKindLabel(artifact)} · {formatArtifactTime(artifact)} · {artifactFolderLabel(artifact)}</span>
              </span>
            </button>
          ))
        )}
      </div>
      <div className="provenance-note">
        <span>数据源</span>
        <span>脚本统计</span>
        <span>AI 判断</span>
      </div>
    </section>
  );
}
