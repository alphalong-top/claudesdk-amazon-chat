import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { RunStatusData, WorkbenchMessage } from "../../types/workbench";
import { shouldShowSettingsLink } from "./chatErrors";
import { commandMenuOpen, filterWorkflowCommands, workflowCommands, type WorkflowCommand } from "./workflowCommands";

function messageText(message: WorkbenchMessage): string {
  const textParts = message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .filter((text) => text.length > 0);
  return textParts
    .join(message.role === "assistant" ? "\n\n" : "")
    .trim();
}

function nextVisibleTextLength(currentLength: number, targetLength: number): number {
  const remaining = targetLength - currentLength;
  if (remaining <= 0) return targetLength;
  if (remaining > 480) return Math.min(targetLength, currentLength + 96);
  if (remaining > 180) return Math.min(targetLength, currentLength + 48);
  return Math.min(targetLength, currentLength + 24);
}

function useStreamingDisplayText(text: string, streaming?: boolean): string {
  const initialLength = streaming ? Math.min(text.length, 96) : text.length;
  const [visibleLength, setVisibleLength] = useState(initialLength);
  const previousTextRef = useRef(text);

  useEffect(() => {
    if (!streaming) {
      previousTextRef.current = text;
      setVisibleLength(text.length);
      return;
    }

    setVisibleLength((current) => {
      const previousText = previousTextRef.current;
      previousTextRef.current = text;
      if (!text.startsWith(previousText)) return Math.min(text.length, 96);
      if (current > text.length) return text.length;
      return current;
    });
  }, [streaming, text]);

  useEffect(() => {
    if (!streaming || visibleLength >= text.length) return;
    const timer = window.setTimeout(() => {
      setVisibleLength((current) => nextVisibleTextLength(current, text.length));
    }, 28);
    return () => window.clearTimeout(timer);
  }, [streaming, text.length, visibleLength]);

  return streaming ? text.slice(0, visibleLength) : text;
}

function ChatMessageView({ message, streaming }: { message: WorkbenchMessage; streaming?: boolean }) {
  const text = useStreamingDisplayText(messageText(message), streaming && message.role === "assistant");
  if (!text) return null;

  return (
    <article className={`chat-message ${message.role}${streaming ? " streaming" : ""}`}>
      <div className="message-role">
        <span>{message.role === "user" ? "你" : "智能体"}</span>
        {streaming ? <small>正在生成</small> : null}
      </div>
      <div className="message-body">
        {message.role === "assistant" ? (
          <>
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
            {streaming ? <span className="stream-cursor" aria-hidden="true" /> : null}
          </>
        ) : (
          <p>{text}</p>
        )}
      </div>
    </article>
  );
}

function PendingAssistantMessage() {
  return (
    <article className="chat-message assistant pending">
      <div className="message-role">
        <span>智能体</span>
        <small>运行中</small>
      </div>
      <div className="message-body typing-indicator" aria-live="polite">
        <span className="typing-dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span>正在生成回答</span>
      </div>
    </article>
  );
}

export function ChatWorkspace({
  messages,
  status,
  error,
  runStatus,
  onSend,
  onStop,
}: {
  messages: WorkbenchMessage[];
  status: string;
  error?: string | null;
  runStatus?: RunStatusData | null;
  onSend: (text: string) => Promise<void> | void;
  onStop: () => Promise<void> | void;
}) {
  const [input, setInput] = useState("");
  const [activeCommandIndex, setActiveCommandIndex] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const hasMessages = messages.some((message) => messageText(message));
  const streaming = status === "submitted" || status === "streaming";
  const busy = streaming || runStatus?.status === "running";
  const placeholder = useMemo(() => "输入 / 选择工作流，或直接描述你的调研需求", []);
  const commandSuggestions = useMemo(() => filterWorkflowCommands(input), [input]);
  const showCommandMenu = commandMenuOpen(input) && commandSuggestions.length > 0 && !busy;
  const errorTitle = useMemo(() => {
    if (!error) return runStatus?.status === "failed" ? "Agent run failed" : "";
    return error.split("\n", 1)[0];
  }, [error, runStatus?.status]);
  const errorDetail = useMemo(() => {
    const lines = error?.split("\n").slice(1).map((line) => line.trim()).filter(Boolean) || [];
    const detail = lines.join("\n").trim();
    if (detail) return detail;
    if (runStatus?.status === "failed" && runStatus.error) return runStatus.error;
    return "";
  }, [error, runStatus?.status, runStatus?.error]);
  const showFailureBanner = !!error || runStatus?.status === "failed";
  const lastMessageWithTextIndex = useMemo(() => {
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      if (messageText(messages[index])) return index;
    }
    return -1;
  }, [messages]);
  const showPendingAssistant = busy && (lastMessageWithTextIndex < 0 || messages[lastMessageWithTextIndex]?.role !== "assistant");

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
                  <span className="workflow-card-command">{item.template}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <>
            {messages.map((message, index) => (
              <ChatMessageView
                key={message.id}
                message={message}
                streaming={busy && index === lastMessageWithTextIndex && message.role === "assistant"}
              />
            ))}
            {showPendingAssistant ? <PendingAssistantMessage /> : null}
          </>
        )}
      </main>
      <footer className="composer">
        {showFailureBanner ? (
          <div className="chat-error" role="alert">
            <div className="chat-error-copy">
              <strong>{errorTitle || "Agent run failed"}</strong>
              {errorDetail ? <span>{errorDetail}</span> : null}
            </div>
            {error && shouldShowSettingsLink(error) ? <a href="/?workspace=settings">打开系统配置</a> : null}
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
