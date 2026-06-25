import type { ConversationListItem } from "../../api/conversations";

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
}: {
  conversations: ConversationListItem[];
  activeId: string | null;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onDelete: (id: string) => void;
  onRename: (id: string) => void;
  onArchive: (id: string) => void;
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
              <button type="button" onClick={() => onSelect(item.id)}>
                <span>{item.title}</span>
                <small>{timeLabel(item.updatedAt)}</small>
              </button>
              <div className="conversation-actions">
                <button type="button" className="icon-action" title="重命名" onClick={() => onRename(item.id)}>↵</button>
                <button type="button" className="icon-action" title="归档" onClick={() => onArchive(item.id)}>−</button>
                <button type="button" className="icon-action" title="删除会话" onClick={() => onDelete(item.id)}>×</button>
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  );
}
