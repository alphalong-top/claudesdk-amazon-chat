import { useState } from "react";
import type { ArtifactSummary } from "../../api/reports";
import type { RunStatusData } from "../../types/workbench";
import { artifactFolderLabel, artifactKindLabel, artifactRunDateLabel, artifactTitle, compareArtifactsByRunTime } from "./artifactPresentation";
import type { CurrentReportSelection } from "./currentReport";

export function ReportRail({
  files,
  current,
  runStatus,
  refreshStatus = "idle",
  arrivalActive = false,
  onOpen,
  onRefresh,
}: {
  files: ArtifactSummary[];
  current?: CurrentReportSelection;
  runStatus?: RunStatusData | null;
  refreshStatus?: "idle" | "refreshing" | "updated" | "failed";
  arrivalActive?: boolean;
  onOpen: (path: string) => void;
  onRefresh: () => void;
}) {
  const [recentReportsExpanded, setRecentReportsExpanded] = useState(false);
  const orderedFiles = [...files].sort(compareArtifactsByRunTime);
  const directArtifact = current?.matched ? current.artifact : null;
  const conversationArtifacts = current?.matched ? current.artifacts : [];
  const recentReportsCollapsible = conversationArtifacts.length > 0;
  const showRecentReports = !recentReportsCollapsible || recentReportsExpanded;
  const currentStatus = currentReportStatus(runStatus, current);

  return (
    <section className="report-rail">
      <div className="section-heading">
        <span>报告与产物</span>
        <div className="section-actions report-rail-actions">
          {refreshStatus !== "idle" ? (
            <span className={`report-refresh-indicator is-${refreshStatus}`}>
              {refreshStatusLabel(refreshStatus)}
            </span>
          ) : null}
          <button type="button" onClick={onRefresh}>刷新</button>
        </div>
      </div>
      <div className="report-rail-body">
        {directArtifact ? (
          <button type="button" className={`current-report-card ${arrivalActive ? "arrival-active" : ""}`} title={artifactTitle(directArtifact)} onClick={() => onOpen(directArtifact.mainPath)}>
            <span>打开本次会话最新报告</span>
            <strong>{artifactTitle(directArtifact)}</strong>
            <small title={`${artifactKindLabel(directArtifact)} · ${artifactRunDateLabel(directArtifact)} · ${directArtifact.mainPath}`}>{artifactKindLabel(directArtifact)} · {artifactRunDateLabel(directArtifact)}</small>
            <em>本会话共 {conversationArtifacts.length || 1} 份产物</em>
          </button>
        ) : (
          <div className={`current-report-card current-report-card--status ${currentStatus.tone}`}>
            <span>{currentStatus.badge}</span>
            <strong>{currentStatus.title}</strong>
            <small>{currentStatus.detail}</small>
            {currentStatus.error ? <em>{currentStatus.error}</em> : null}
          </div>
        )}
        {conversationArtifacts.length > 0 ? (
          <>
            <div className="report-list-heading">本会话产物 · {conversationArtifacts.length} 份</div>
            <div className="conversation-report-list">
              {conversationArtifacts.map((artifact) => (
                <button key={artifact.id} type="button" className="conversation-report-row" title={artifactTitle(artifact)} onClick={() => onOpen(artifact.mainPath)}>
                  <span className="report-kind">{artifactKindLabel(artifact).slice(0, 2)}</span>
                  <span className="report-main">
                    <span className="report-name">{artifactTitle(artifact)}</span>
                    <span className="report-group" title={`${artifactKindLabel(artifact)} · ${artifactRunDateLabel(artifact)} · ${artifact.mainPath}`}>{artifactKindLabel(artifact)} · {artifactRunDateLabel(artifact)}</span>
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : null}
        {recentReportsCollapsible ? (
          <button
            type="button"
            className="report-list-heading report-list-toggle"
            aria-expanded={recentReportsExpanded}
            onClick={() => setRecentReportsExpanded((expanded) => !expanded)}
          >
            <span>最近其他报告</span>
            <small>{recentReportsExpanded ? "折叠" : "展开"} · {orderedFiles.length} 份</small>
          </button>
        ) : (
          <div className="report-list-heading">最近报告（非本次兜底）</div>
        )}
        {showRecentReports ? (
          <div className="report-list">
            {files.length === 0 ? (
              <p className="empty-note">分析完成后，报告会自动出现在这里。</p>
            ) : (
              orderedFiles.slice(0, 12).map((artifact) => (
                <button key={artifact.id} type="button" className="report-row" title={artifactTitle(artifact)} onClick={() => onOpen(artifact.mainPath)}>
                  <span className="report-kind">{artifactKindLabel(artifact).slice(0, 2)}</span>
                  <span className="report-main">
                    <span className="report-name">{artifactTitle(artifact)}</span>
                    <span className="report-group" title={`${artifactKindLabel(artifact)} · ${artifactRunDateLabel(artifact)} · ${artifactFolderLabel(artifact)} · ${artifact.mainPath}`}>{artifactKindLabel(artifact)} · {artifactRunDateLabel(artifact)} · {artifactFolderLabel(artifact)}</span>
                  </span>
                </button>
              ))
            )}
          </div>
        ) : null}
        <div className="provenance-note">
          <span>数据源</span>
          <span>脚本统计</span>
          <span>AI 判断</span>
        </div>
      </div>
    </section>
  );
}

function refreshStatusLabel(status: "idle" | "refreshing" | "updated" | "failed"): string {
  if (status === "refreshing") return "同步中";
  if (status === "updated") return "已更新";
  if (status === "failed") return "同步失败";
  return "";
}

function currentReportStatus(
  runStatus: RunStatusData | null | undefined,
  current: CurrentReportSelection | undefined,
): { badge: string; title: string; detail: string; error?: string; tone: string } {
  if (runStatus?.status === "running") {
    return {
      badge: "运行中",
      title: "本次调研运行中",
      detail: "报告生成后会自动出现在这里；下面的最近报告不代表本次运行结果。",
      tone: "is-running",
    };
  }

  if (runStatus?.status === "failed") {
    return {
      badge: "失败",
      title: "本次运行失败，未生成报告",
      detail: "失败详情会显示在聊天区的运行状态里。",
      error: runStatus.error,
      tone: "is-failed",
    };
  }

  if (runStatus?.status === "cancelled") {
    return {
      badge: "已取消",
      title: "本次运行已取消",
      detail: "当前会话没有生成可匹配的报告。",
      tone: "is-muted",
    };
  }

  if (current?.reason === "empty") {
    return {
      badge: "待生成",
      title: "本次会话报告尚未生成",
      detail: "完成一次调研后，这里会显示本次会话对应的报告入口。",
      tone: "is-muted",
    };
  }

  return {
    badge: "未匹配",
    title: "本次会话报告尚未匹配",
    detail: "下面只列出最近报告；只有上方出现“打开本次会话报告”才表示已匹配到当前会话产物。",
    tone: "is-muted",
  };
}
