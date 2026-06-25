import { useMemo } from "react";
import type { ReportFile } from "../../types";
import { flattenReportTree, primaryReportFiles } from "./reportTree";

function kindLabel(kind: string) {
  if (kind === "markdown") return "MD";
  if (kind === "html") return "HTML";
  if (kind === "json") return "JSON";
  if (kind === "csv") return "CSV";
  return "FILE";
}

export function ReportRail({
  files,
  onOpen,
  onRefresh,
}: {
  files: ReportFile[];
  onOpen: (path: string) => void;
  onRefresh: () => void;
}) {
  const reports = useMemo(() => primaryReportFiles(flattenReportTree(files)).slice(0, 12), [files]);

  return (
    <section className="report-rail">
      <div className="section-heading">
        <span>报告与产物</span>
        <button type="button" onClick={onRefresh}>刷新</button>
      </div>
      <div className="report-list">
        {reports.length === 0 ? (
          <p className="empty-note">分析完成后，报告会自动出现在这里。</p>
        ) : (
          reports.map((file) => (
            <button key={file.path} type="button" className="report-row" onClick={() => onOpen(file.path)}>
              <span className="report-kind">{kindLabel(file.kind)}</span>
              <span className="report-main">
                <span className="report-name">{file.name}</span>
                <span className="report-group">{file.group}</span>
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
