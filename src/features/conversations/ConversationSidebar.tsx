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
  pendingActionId,
}: {
  conversations: ConversationListItem[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDelete: (id: string) => void;
  onRename: (id: string) => void;
  onArchive: (id: string) => void;
  pendingActionId?: string | null;
}) {
  return (
    <aside className="conversation-sidebar">
      <div className="brand-block">
        <div className="brand-mark">A</div>
        <div>
          <h1>AmazonChat</h1>
          <p>Seller Research Workbench</p>
        </div>
      </div>
      <button type="button" className="new-chat-button" onClick={onCreate}>新建调研</button>
      <a className="sidebar-link" href="/?workspace=reports">报告工作台</a>
      <a className="sidebar-link" href="/?workspace=settings">系统配置</a>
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
                <span>{item.title}</span>
                <small>{timeLabel(item.updatedAt)}</small>
              </button>
              <div className="conversation-actions">
                <button type="button" className="text-action" onClick={() => onRename(item.id)} disabled={pendingActionId === item.id}>
                  {conversationActionLabels.rename}
                </button>
                <button type="button" className="text-action" onClick={() => onArchive(item.id)} disabled={pendingActionId === item.id}>
                  {conversationActionLabels.archive}
                </button>
                <button type="button" className="text-action danger" onClick={() => onDelete(item.id)} disabled={pendingActionId === item.id}>
                  {conversationActionLabels.delete}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
