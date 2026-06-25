import { useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { WorkbenchMessage } from "../../types/workbench";
import { shouldShowSettingsLink } from "./chatErrors";
import { commandMenuOpen, filterWorkflowCommands, workflowCommands, type WorkflowCommand } from "./workflowCommands";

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
  error,
  onSend,
  onStop,
}: {
  messages: WorkbenchMessage[];
  status: string;
  error?: string | null;
  onSend: (text: string) => Promise<void> | void;
  onStop: () => Promise<void> | void;
}) {
  const [input, setInput] = useState("");
  const [activeCommandIndex, setActiveCommandIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const hasMessages = messages.some((message) => messageText(message));
  const busy = status === "submitted" || status === "streaming";
  const placeholder = useMemo(() => "输入 / 选择工作流，或直接描述你的调研需求", []);
  const commandSuggestions = useMemo(() => filterWorkflowCommands(input), [input]);
  const showCommandMenu = commandMenuOpen(input) && commandSuggestions.length > 0 && !busy;

  function fillCommand(command: WorkflowCommand) {
    setInput(command.template);
    setActiveCommandIndex(0);
    window.setTimeout(() => {
      textareaRef.current?.focus();
      textareaRef.current?.setSelectionRange(command.template.length, command.template.length);
    }, 0);
  }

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
              {workflowCommands.map((item) => (
                <button key={item.id} type="button" onClick={() => fillCommand(item)}>
                  <span>{item.title}</span>
                  <strong>{item.summary}</strong>
                  <small>参数：{item.parameters}</small>
                  <small>输出：{item.output}</small>
                  <code>{item.template}</code>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message) => <ChatMessageView key={message.id} message={message} />)
        )}
      </main>
      <footer className="composer">
        {error ? (
          <div className="chat-error">
            <span>{error}</span>
            {shouldShowSettingsLink(error) ? <a href="/?workspace=settings">打开系统配置</a> : null}
          </div>
        ) : null}
        {showCommandMenu ? (
          <div className="command-menu" role="listbox" aria-label="可用工作流命令">
            {commandSuggestions.map((item, index) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={index === activeCommandIndex}
                className={index === activeCommandIndex ? "active" : ""}
                onMouseEnter={() => setActiveCommandIndex(index)}
                onClick={() => fillCommand(item)}
              >
                <span>{item.command}</span>
                <strong>{item.title}</strong>
                <small>{item.summary}</small>
              </button>
            ))}
          </div>
        ) : null}
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(event) => {
            setInput(event.target.value);
            setActiveCommandIndex(0);
          }}
          onKeyDown={(event) => {
            if (showCommandMenu && event.key === "ArrowDown") {
              event.preventDefault();
              setActiveCommandIndex((index) => (index + 1) % commandSuggestions.length);
              return;
            }
            if (showCommandMenu && event.key === "ArrowUp") {
              event.preventDefault();
              setActiveCommandIndex((index) => (index - 1 + commandSuggestions.length) % commandSuggestions.length);
              return;
            }
            if (showCommandMenu && (event.key === "Enter" || event.key === "Tab")) {
              event.preventDefault();
              fillCommand(commandSuggestions[activeCommandIndex] || commandSuggestions[0]);
              return;
            }
            if (showCommandMenu && event.key === "Escape") {
              event.preventDefault();
              setInput("");
              setActiveCommandIndex(0);
              return;
            }
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              submit();
            }
          }}
          placeholder={placeholder}
          rows={3}
        />
        <div className="composer-actions">
          <span>输入 / 选择工作流；Enter 发送，Shift + Enter 换行</span>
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
