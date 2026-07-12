import { ThreadPrimitive } from "@assistant-ui/react";
import { Bot, ChevronDown, SendHorizontal, Square, UserRound } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type {
  ChatExecutionOptions,
  ChatExecutionSelection,
  RunStatusData,
  ToolEventData,
  WorkbenchMessage,
} from "../../types/workbench";
import { formatToolEventSummary, toolEventTone } from "../../lib/formatToolEvent";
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

function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}秒`;
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return rest ? `${minutes}分${rest}秒` : `${minutes}分钟`;
}

function activityTitle(runStatus: RunStatusData | null | undefined, currentEvent: ToolEventData | null): string {
  if (currentEvent) return formatToolEventSummary(currentEvent);
  if (runStatus?.status === "running") return "智能体正在运行";
  return "正在启动智能体";
}

function AgentActivityPanel({
  runStatus,
  events,
}: {
  runStatus?: RunStatusData | null;
  events: ToolEventData[];
}) {
  const now = Date.now();
  const orderedEvents = useMemo(() => [...events].sort((a, b) => a.startedAt - b.startedAt), [events]);
  const latestEvents = orderedEvents.slice(-5).reverse();
  const currentEvent = [...orderedEvents].reverse().find((event) => event.status === "running") || latestEvents[0] || null;
  const startedAt = currentEvent?.startedAt || (runStatus?.durationMs ? now - runStatus.durationMs : null);
  const elapsed = startedAt ? formatElapsed(now - startedAt) : null;
  const completedCount = events.filter((event) => event.status === "done").length;
  const failedCount = events.filter((event) => event.status === "failed").length;

  return (
    <div className="agent-activity-panel" aria-live="polite">
      <div className="agent-activity-header">
        <span className="agent-activity-pulse" aria-hidden="true" />
        <div>
          <strong>{activityTitle(runStatus, currentEvent)}</strong>
          <small>
            {currentEvent ? `${currentEvent.kind} · ${currentEvent.status}` : "等待首个进度事件"}
            {elapsed ? ` · ${elapsed}` : ""}
          </small>
        </div>
      </div>
      <div className="agent-activity-meter" aria-hidden="true">
        <span />
      </div>
      <div className="agent-activity-stats">
        <span>{runStatus?.provider || "agent"}</span>
        <span>{runStatus?.model || "准备中"}</span>
        {runStatus?.reasoningEffort ? <span>{runStatus.reasoningEffort}</span> : null}
        <span>{events.length ? `${events.length} 个事件` : "正在连接"}</span>
        {completedCount ? <span>{completedCount} 已完成</span> : null}
        {failedCount ? <span className="danger">{failedCount} 失败</span> : null}
      </div>
      <div className="agent-activity-list">
        {latestEvents.length === 0 ? (
          <div className="agent-activity-empty">
            <span>正在建立运行通道，收到工具进度后会直接显示在这里。</span>
          </div>
        ) : latestEvents.map((event) => (
          <div key={event.id} className={`agent-activity-item ${toolEventTone(event.status)}`}>
            <span className="agent-activity-dot" />
            <div>
              <strong>{formatToolEventSummary(event)}</strong>
              <small>{event.name}</small>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ThreadFrame({
  assistantUiRuntime,
  autoScroll,
  children,
}: {
  assistantUiRuntime?: boolean;
  autoScroll: boolean;
  children: ReactNode;
}) {
  if (!assistantUiRuntime) {
    return <main className="message-scroll chat-thread-fallback">{children}</main>;
  }

  return (
    <ThreadPrimitive.Root className="assistant-thread-root" data-assistant-ui="thread">
      <ThreadPrimitive.Viewport className="message-scroll assistant-thread-viewport" autoScroll={autoScroll} turnAnchor="bottom">
        {children}
        <ThreadPrimitive.ScrollToBottom className="thread-scroll-button" aria-label="滚动到底部">
          <ChevronDown aria-hidden="true" size={16} strokeWidth={2.4} />
        </ThreadPrimitive.ScrollToBottom>
      </ThreadPrimitive.Viewport>
    </ThreadPrimitive.Root>
  );
}

function ChatMessageView({
  message,
  streaming,
  runStatus,
  toolEvents,
}: {
  message: WorkbenchMessage;
  streaming?: boolean;
  runStatus?: RunStatusData | null;
  toolEvents: ToolEventData[];
}) {
  const text = useStreamingDisplayText(messageText(message), streaming && message.role === "assistant");
  if (!text) return null;

  return (
    <article className={`chat-message ${message.role}${streaming ? " streaming" : ""}`}>
      <div className="message-avatar" aria-hidden="true">
        {message.role === "user" ? <UserRound size={16} strokeWidth={2.3} /> : <Bot size={16} strokeWidth={2.3} />}
      </div>
      <div className="message-stack">
        <div className="message-role">
          <span>{message.role === "user" ? "你" : "智能体"}</span>
          {streaming ? <small>正在生成</small> : null}
        </div>
        <div className="message-body">
          {message.role === "assistant" ? (
            <>
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{text}</ReactMarkdown>
              {streaming ? <AgentActivityPanel runStatus={runStatus} events={toolEvents} /> : null}
              {streaming ? <span className="stream-cursor" aria-hidden="true" /> : null}
            </>
          ) : (
            <p>{text}</p>
          )}
        </div>
      </div>
    </article>
  );
}

function PendingAssistantMessage({
  runStatus,
  toolEvents,
}: {
  runStatus?: RunStatusData | null;
  toolEvents: ToolEventData[];
}) {
  return (
    <article className="chat-message assistant pending">
      <div className="message-avatar" aria-hidden="true">
        <Bot size={16} strokeWidth={2.3} />
      </div>
      <div className="message-stack">
        <div className="message-role">
          <span>智能体</span>
          <small>运行中</small>
        </div>
        <div className="message-body pending-activity" aria-live="polite">
          <AgentActivityPanel runStatus={runStatus} events={toolEvents} />
        </div>
      </div>
    </article>
  );
}

export function ChatWorkspace({
  messages,
  status,
  error,
  runStatus,
  toolEvents = [],
  executionOptions,
  executionSelection,
  onExecutionChange,
  onSend,
  onStop,
  onRetry,
  assistantUiRuntime = false,
}: {
  messages: WorkbenchMessage[];
  status: string;
  error?: string | null;
  runStatus?: RunStatusData | null;
  toolEvents?: ToolEventData[];
  executionOptions?: ChatExecutionOptions | null;
  executionSelection?: ChatExecutionSelection | null;
  onExecutionChange?: (selection: ChatExecutionSelection) => void;
  onSend: (text: string) => Promise<void> | void;
  onStop: () => Promise<void> | void;
  onRetry?: () => Promise<void> | void;
  assistantUiRuntime?: boolean;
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
  const canRetry = showFailureBanner && !busy && !!onRetry;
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

  async function submit(text = input.trim() || textareaRef.current?.value.trim() || "") {
    if (!text || busy) return;
    setInput("");
    if (textareaRef.current) textareaRef.current.value = "";
    await onSend(text);
  }

  function updateInputValue(value: string) {
    setInput(value);
    setActiveCommandIndex(0);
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
      <ThreadFrame assistantUiRuntime={assistantUiRuntime} autoScroll={hasMessages}>
        {!hasMessages ? (
          <div className="welcome-panel">
            <div className="welcome-copy">
              <span>assistant-ui thread</span>
              <h3>选择一个工作流开始</h3>
              <p>主会话保留对话、结论和当前进度；报告文件与证据链在右侧和报告工作台中展开。</p>
            </div>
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
                runStatus={runStatus}
                toolEvents={toolEvents}
              />
            ))}
            {showPendingAssistant ? <PendingAssistantMessage runStatus={runStatus} toolEvents={toolEvents} /> : null}
          </>
        )}
      </ThreadFrame>
      <footer className="composer">
        {showFailureBanner ? (
          <div className="chat-error" role="alert">
            <div className="chat-error-copy">
              <strong>{errorTitle || "Agent run failed"}</strong>
              {errorDetail ? <span>{errorDetail}</span> : null}
            </div>
            <div className="chat-error-actions">
              {canRetry ? <button type="button" className="secondary-button" onClick={onRetry}>重试</button> : null}
              {error && shouldShowSettingsLink(error) ? <a href="/?workspace=settings">打开系统配置</a> : null}
            </div>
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
          onChange={(event) => updateInputValue(event.target.value)}
          onInput={(event) => updateInputValue(event.currentTarget.value)}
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
          <div className="composer-preferences">
            {executionOptions && executionSelection && onExecutionChange ? (
              <div className="execution-controls" role="group" aria-label="模型执行选项">
                <label>
                  <span>模型</span>
                  <select
                    aria-label="模型"
                    title={executionSelection.model}
                    value={executionSelection.model}
                    disabled={busy}
                    onChange={(event) => onExecutionChange({ ...executionSelection, model: event.target.value })}
                  >
                    {executionOptions.models.map((model) => (
                      <option key={model} value={model}>{model}</option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>思考</span>
                  <select
                    aria-label="思考程度"
                    value={executionSelection.reasoningEffort}
                    disabled={busy}
                    onChange={(event) => onExecutionChange({ ...executionSelection, reasoningEffort: event.target.value })}
                  >
                    {executionOptions.reasoningEfforts.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </select>
                </label>
              </div>
            ) : null}
            <span className="composer-hint">输入 / 选择工作流；Enter 发送，Shift + Enter 换行</span>
          </div>
          {busy ? (
            <button type="button" className="secondary-button composer-icon-button" onClick={onStop} aria-label="停止生成">
              <Square aria-hidden="true" size={15} strokeWidth={2.5} />
              <span>停止</span>
            </button>
          ) : (
            <button type="button" className="primary-button composer-icon-button" onClick={() => submit()} disabled={!input.trim()} aria-label="发送消息">
              <SendHorizontal aria-hidden="true" size={16} strokeWidth={2.5} />
              <span>发送</span>
            </button>
          )}
        </div>
      </footer>
    </section>
  );
}
