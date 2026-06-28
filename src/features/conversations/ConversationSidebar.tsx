import { Archive, FileText, FolderOpen, Orbit, Pencil, Trash2 } from "lucide-react";
import type { ConversationListItem } from "../../api/conversations";
import { conversationActionLabels } from "./conversationActions";

function timeLabel(value: number) {
  return new Intl.DateTimeFormat("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).format(value);
}

export function ConversationSidebar({
  conversations,
  activeId,
  onSelect,
  onCreate,
  onDelete,
  onRename,
  onArchive,
  onOpenReports,
  onOpenConversationReports,
  reportConversationIds,
  currentReportCount,
  reportArrivalActive,
  pendingActionId,
}: {
  conversations: ConversationListItem[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDelete: (id: string) => void;
  onRename: (id: string) => void;
  onArchive: (id: string) => void;
  onOpenReports: () => void;
  onOpenConversationReports: (id: string) => void;
  reportConversationIds?: ReadonlySet<string>;
  currentReportCount?: number;
  reportArrivalActive?: boolean;
  pendingActionId?: string | null;
}) {
  return (
    <aside className="conversation-sidebar">
      <div className="brand-block">
        <div className="brand-mark" aria-hidden="true">
          <Orbit size={20} strokeWidth={2.1} />
        </div>
        <div>
          <h1>AmazonChat</h1>
          <p>Seller Research Workbench</p>
        </div>
      </div>
      <button type="button" className="new-chat-button" onClick={onCreate}>新建调研</button>
      <button type="button" className={`sidebar-report-button ${reportArrivalActive ? "arrival-active" : ""}`} onClick={onOpenReports}>
        <FolderOpen aria-hidden="true" size={18} strokeWidth={2.2} />
        <span>
          <strong>{currentReportCount ? "打开当前会话报告" : "查看报告工作台"}</strong>
          <small>{currentReportCount ? `${currentReportCount} 份当前会话产物` : "报告、看板、源数据"}</small>
        </span>
      </button>
      <div className="section-heading sidebar-heading">
        <span>会话</span>
      </div>
      <div className="conversation-list">
        {conversations.length === 0 ? (
          <p className="empty-note">暂无已保存会话。</p>
        ) : (
          conversations.map((item) => (
            <div key={item.id} className={`conversation-item ${item.id === activeId ? "active" : ""}`}>
              <button type="button" onClick={() => onSelect(item.id)} disabled={pendingActionId === item.id}>
                <span title={item.title}>{item.title}</span>
                <small>{timeLabel(item.updatedAt)}</small>
              </button>
              <div className="conversation-actions">
                {reportConversationIds?.has(item.id) ? (
                  <button
                    type="button"
                    className={`icon-action report-action ${item.id === activeId ? "active" : ""}`}
                    aria-label="报告"
                    data-tooltip="报告"
                    onClick={() => onOpenConversationReports(item.id)}
                    disabled={pendingActionId === item.id}
                  >
                    <FileText aria-hidden="true" size={15} strokeWidth={2.2} />
                  </button>
                ) : null}
                <button
                  type="button"
                  className="icon-action"
                  aria-label={conversationActionLabels.rename}
                  data-tooltip={conversationActionLabels.rename}
                  onClick={() => onRename(item.id)}
                  disabled={pendingActionId === item.id}
                >
                  <Pencil aria-hidden="true" size={15} strokeWidth={2.2} />
                </button>
                <button
                  type="button"
                  className="icon-action"
                  aria-label={conversationActionLabels.archive}
                  data-tooltip={conversationActionLabels.archive}
                  onClick={() => onArchive(item.id)}
                  disabled={pendingActionId === item.id}
                >
                  <Archive aria-hidden="true" size={15} strokeWidth={2.2} />
                </button>
                <button
                  type="button"
                  className="icon-action danger"
                  aria-label={conversationActionLabels.delete}
                  data-tooltip={conversationActionLabels.delete}
                  onClick={() => onDelete(item.id)}
                  disabled={pendingActionId === item.id}
                >
                  <Trash2 aria-hidden="true" size={15} strokeWidth={2.2} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
