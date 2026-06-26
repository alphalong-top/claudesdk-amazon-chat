import type { RunStatusData, ToolEventData } from "../../types/workbench";
import { formatToolEventSummary, toolEventTone } from "../../lib/formatToolEvent";

export function ToolTimeline({
  runStatus,
  events,
}: {
  runStatus: RunStatusData | null;
  events: ToolEventData[];
}) {
  return (
    <aside className="tool-timeline">
      <div className="section-heading">
        <span>运行时间线</span>
        <span className={`run-pill ${runStatus?.status || "idle"}`}>{runStatus?.status || "idle"}</span>
      </div>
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
    </aside>
  );
}
