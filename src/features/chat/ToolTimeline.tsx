import { useEffect, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { RunStatusData, ToolEventData } from "../../types/workbench";
import { formatToolEventSummary, toolEventTone } from "../../lib/formatToolEvent";

export function ToolTimeline({
  runStatus,
  events,
}: {
  runStatus: RunStatusData | null;
  events: ToolEventData[];
}) {
  const [expanded, setExpanded] = useState(false);
  const status = runStatus?.status || "idle";
  const eventLabel = `${events.length} 个事件`;

  useEffect(() => {
    if (status === "running" || status === "failed") setExpanded(true);
  }, [status]);

  return (
    <aside className={`tool-timeline ${expanded ? "is-expanded" : "is-collapsed"} status-${status}`}>
      <button
        type="button"
        className="timeline-toggle"
        aria-expanded={expanded}
        aria-controls="tool-timeline-content"
        onClick={() => setExpanded((current) => !current)}
        title={expanded ? "折叠运行时间线" : "展开运行时间线"}
      >
        <span className="timeline-toggle-main">
          {expanded ? <ChevronDown aria-hidden="true" size={16} strokeWidth={2.4} /> : <ChevronRight aria-hidden="true" size={16} strokeWidth={2.4} />}
          <span>运行时间线</span>
        </span>
        <span className="timeline-toggle-meta">
          <span className="timeline-count">{eventLabel}</span>
          <span className={`run-pill ${status}`}>{status}</span>
        </span>
      </button>
      {expanded ? (
        <div id="tool-timeline-content" className="timeline-content">
          {runStatus && (
            <div className="run-summary">
              <strong>{runStatus.provider}</strong>
              <span>{runStatus.model}</span>
              {runStatus.durationMs ? <span>{Math.round(runStatus.durationMs / 1000)}s</span> : null}
            </div>
          )}
          {runStatus?.status === "failed" && runStatus.error ? (
            <div className="run-error-detail">
              <strong>失败原因</strong>
              <span>{runStatus.error}</span>
            </div>
          ) : null}
          <div className="timeline-list">
            {events.length === 0 ? (
              <p className="empty-note">工具调用会在这里折叠展示，不再污染主会话。</p>
            ) : (
              events.map((event) => (
                <div key={event.id} className={`timeline-event ${toolEventTone(event.status)}`}>
                  <span className="timeline-dot" />
                  <div>
                    <strong>{formatToolEventSummary(event)}</strong>
                    <span>{event.name}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : null}
    </aside>
  );
}
