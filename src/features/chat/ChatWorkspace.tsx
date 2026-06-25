import { useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { WorkbenchMessage } from "../../types/workbench";

const templates = [
  { title: "产品深度调研", text: '/product-research "helium tank for balloons" US' },
  { title: "品类选品", text: "/category-selection helium tank US --limit 50" },
  { title: "关键词调研", text: "/keyword-research B07PWTJ4H1 US" },
  { title: "评论分析", text: "/review-analysis B07PWTJ4H1 US" },
];

function messageText(message: WorkbenchMessage): string {
  return message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("")
    .trim();
}

function ChatMessageView({ message }: { message: WorkbenchMessage }) {
  const text = messageText(message);
  if (!text) return null;

  return (
    <article className={`chat-message ${message.role}`}>
      <div className="message-role">{message.role === "user" ? "你" : "智能体"}</div>
      <div className="message-body">
        {message.role === "assistant" ? (
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
        ) : (
          <p>{text}</p>
        )}
      </div>
    </article>
  );
}

export function ChatWorkspace({
  messages,
  status,
  onSend,
  onStop,
}: {
  messages: WorkbenchMessage[];
  status: string;
  onSend: (text: string) => Promise<void> | void;
  onStop: () => Promise<void> | void;
}) {
  const [input, setInput] = useState("");
  const hasMessages = messages.some((message) => messageText(message));
  const busy = status === "submitted" || status === "streaming";
  const placeholder = useMemo(() => '输入命令，例如 /product-research "helium tank for balloons" US', []);

  async function submit(text = input.trim()) {
    if (!text || busy) return;
    setInput("");
    await onSend(text);
  }

  return (
    <section className="chat-workspace">
      <header className="workspace-header">
        <div>
          <p>AI Research Session</p>
          <h2>亚马逊卖家调研</h2>
        </div>
        <span className={`status-badge ${busy ? "active" : "ready"}`}>{busy ? "运行中" : "就绪"}</span>
      </header>
      <main className="message-scroll">
        {!hasMessages ? (
          <div className="welcome-panel">
            <h3>选择一个工作流开始</h3>
            <p>主会话只保留对话与结论，工具调用、报告文件和证据链会在两侧面板中展开。</p>
            <div className="template-grid">
              {templates.map((item) => (
                <button key={item.title} type="button" onClick={() => submit(item.text)}>
                  <span>{item.title}</span>
                  <small>{item.text}</small>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message) => <ChatMessageView key={message.id} message={message} />)
        )}
      </main>
      <footer className="composer">
        <textarea
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              submit();
            }
          }}
          placeholder={placeholder}
          rows={3}
        />
        <div className="composer-actions">
          <span>Enter 发送，Shift + Enter 换行</span>
          {busy ? (
            <button type="button" className="secondary-button" onClick={onStop}>停止</button>
          ) : (
            <button type="button" className="primary-button" onClick={() => submit()} disabled={!input.trim()}>发送</button>
          )}
        </div>
      </footer>
    </section>
  );
}
