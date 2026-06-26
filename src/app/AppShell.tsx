import { useCallback, useEffect, useMemo, useState } from "react";
import { DefaultChatTransport } from "ai";
import { useChat } from "@ai-sdk/react";
import { Settings } from "lucide-react";
import { ChatWorkspace } from "../features/chat/ChatWorkspace";
import { ToolTimeline } from "../features/chat/ToolTimeline";
import { ConversationSidebar } from "../features/conversations/ConversationSidebar";
import { deleteConversationLabel } from "../features/conversations/conversationActions";
import { selectCurrentReport } from "../features/reports/currentReport";
import { ReportRail } from "../features/reports/ReportRail";
import { ReportWorkspace } from "../features/reports/ReportWorkspace";
import { SettingsPage } from "../features/settings/SettingsPage";
import { archiveConversation, createConversation, deleteConversation, getConversation, listConversations, renameConversation, type ConversationListItem } from "../api/conversations";
import { listArtifacts, type ArtifactSummary } from "../api/reports";
import type { RunStatusData, ToolEventData, WorkbenchMessage } from "../types/workbench";
import { chooseConversationToRestore, clearActiveConversationId, readActiveConversationId, writeActiveConversationId } from "./activeConversationMemory";
import { buildWorkbenchUrl, parseWorkbenchLocation, type WorkbenchLocationState } from "./workbenchNavigation";

function persistedMessagesToUi(messages: Awaited<ReturnType<typeof getConversation>>["messages"]): WorkbenchMessage[] {
  return messages.map((message) => ({
    id: message.id,
    role: message.role,
    parts: [{ type: "text", text: message.content }],
  }));
}

export function AppShell() {
  const initialLocationState = useMemo(() => parseWorkbenchLocation(window.location.search), []);
  const [conversations, setConversations] = useState<ConversationListItem[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [reports, setReports] = useState<ArtifactSummary[]>([]);
  const [toolEvents, setToolEvents] = useState<ToolEventData[]>([]);
  const [runStatus, setRunStatus] = useState<RunStatusData | null>(null);
  const [pendingConversationActionId, setPendingConversationActionId] = useState<string | null>(null);
  const [conversationError, setConversationError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(initialLocationState.settingsOpen);
  const [reportWorkspaceOpen, setReportWorkspaceOpen] = useState(initialLocationState.reportWorkspaceOpen);
  const [initialReportPath, setInitialReportPath] = useState<string | null>(initialLocationState.initialReportPath);

  const transport = useMemo(
    () =>
      new DefaultChatTransport<WorkbenchMessage>({
        api: "/api/chat",
        fetch: async (input, init) => {
          const response = await fetch(input, init);
          if (!response.ok) {
            const text = await response.text();
            let message = text || "聊天请求失败";
            try {
              const payload = JSON.parse(text) as { error?: string };
              message = payload.error || message;
            } catch {
              // Keep the original response text when it is not JSON.
            }
            throw new Error(message);
          }
          return response;
        },
        prepareSendMessagesRequest: ({ messages, body }) => ({
          body: {
            ...body,
            messages,
            conversationId: activeConversationId,
          },
        }),
      }),
    [activeConversationId],
  );

  const chat = useChat<WorkbenchMessage>({
    transport,
    onData: (part) => {
      if (part.type === "data-tool-event") {
        setToolEvents((previous) => {
          const rest = previous.filter((event) => event.id !== part.id);
          return [...rest, part.data];
        });
      }
      if (part.type === "data-run-status") {
        setRunStatus(part.data);
        if (part.data.status === "failed") {
          console.error("[Workbench][RunFailed]", part.data);
        }
        if (part.data.status === "completed") {
          listArtifacts().then(setReports).catch(() => undefined);
        }
      }
    },
    onFinish: async () => {
      const items = await listConversations();
      setConversations(items);
      if (activeConversationId) {
        writeActiveConversationId(activeConversationId);
      } else if (items[0]) {
        setActiveConversationId(items[0].id);
        writeActiveConversationId(items[0].id);
      }
      setReports(await listArtifacts());
    },
    onError: (error) => {
      console.error("[Workbench][ChatError]", error);
      setChatError(error.message || "聊天请求失败");
    },
  });
  const currentReport = useMemo(
    () => selectCurrentReport(chat.messages, reports, { conversationId: activeConversationId, runId: runStatus?.runId }),
    [activeConversationId, chat.messages, reports, runStatus?.runId],
  );

  async function loadConversation(id: string, options: { remember?: boolean } = {}) {
    setPendingConversationActionId(id);
    setConversationError(null);
    try {
      const detail = await getConversation(id);
      setActiveConversationId(id);
      if (options.remember !== false) writeActiveConversationId(id);
      setToolEvents([]);
      setRunStatus(null);
      chat.setMessages(persistedMessagesToUi(detail.messages));
    } catch {
      setConversationError("会话加载失败，请刷新后重试。");
    } finally {
      setPendingConversationActionId(null);
    }
  }

  const refreshConversations = useCallback(async () => {
    const items = await listConversations();
    setConversations(items);
  }, []);

  const refreshReports = useCallback(async () => {
    setReports(await listArtifacts());
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function restoreInitialConversation() {
      const items = await listConversations();
      if (cancelled) return;
      setConversations(items);
      const restoreId = chooseConversationToRestore(items, readActiveConversationId(), null);
      if (!restoreId) return;
      setPendingConversationActionId(restoreId);
      try {
        const detail = await getConversation(restoreId);
        if (cancelled) return;
        setActiveConversationId(restoreId);
        setToolEvents([]);
        setRunStatus(null);
        chat.setMessages(persistedMessagesToUi(detail.messages));
      } catch {
        if (!cancelled) setConversationError("会话加载失败，请刷新后重试。");
      } finally {
        if (!cancelled) setPendingConversationActionId(null);
      }
    }

    restoreInitialConversation().catch(() => undefined);
    refreshReports().catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [refreshReports]);

  useEffect(() => {
    function syncFromLocation() {
      const next = parseWorkbenchLocation(window.location.search);
      setSettingsOpen(next.settingsOpen);
      setReportWorkspaceOpen(next.reportWorkspaceOpen);
      setInitialReportPath(next.initialReportPath);
    }

    window.addEventListener("popstate", syncFromLocation);
    return () => window.removeEventListener("popstate", syncFromLocation);
  }, []);

  function navigateWorkbench(state: WorkbenchLocationState) {
    window.history.pushState({}, "", buildWorkbenchUrl(state));
    setSettingsOpen(state.settingsOpen);
    setReportWorkspaceOpen(state.reportWorkspaceOpen);
    setInitialReportPath(state.initialReportPath);
  }

  function closeWorkbenchOverlay() {
    navigateWorkbench({ settingsOpen: false, reportWorkspaceOpen: false, initialReportPath: null });
  }

  function openReports(path: string | null = null) {
    navigateWorkbench({ settingsOpen: false, reportWorkspaceOpen: true, initialReportPath: path });
  }

  function openSettings() {
    navigateWorkbench({ settingsOpen: true, reportWorkspaceOpen: false, initialReportPath: null });
  }

  async function selectConversation(id: string) {
    await loadConversation(id);
  }

  async function startConversation() {
    const created = await createConversation("新调研");
    setActiveConversationId(created.id);
    writeActiveConversationId(created.id);
    setToolEvents([]);
    setRunStatus(null);
    chat.setMessages([]);
    await refreshConversations();
  }

  async function removeConversation(id: string) {
    const deleteArtifacts = window.confirm("是否同时删除这个会话关联的报告文件？确定会删除报告文件，取消则仅删除会话。");
    const confirmed = window.confirm(deleteConversationLabel(deleteArtifacts));
    if (!confirmed) return;
    setPendingConversationActionId(id);
    setConversationError(null);
    try {
      await deleteConversation(id, deleteArtifacts);
      if (activeConversationId === id) {
        setActiveConversationId(null);
        clearActiveConversationId();
        chat.setMessages([]);
        setToolEvents([]);
        setRunStatus(null);
      }
      await refreshConversations();
    } catch {
      setConversationError("删除会话失败，请刷新后重试。");
    } finally {
      setPendingConversationActionId(null);
    }
  }

  async function renameCurrentConversation(id: string) {
    const item = conversations.find((conversation) => conversation.id === id);
    const title = window.prompt("新的会话名称", item?.title || "");
    if (!title?.trim()) return;
    setPendingConversationActionId(id);
    setConversationError(null);
    try {
      await renameConversation(id, title.trim());
      await refreshConversations();
    } catch {
      setConversationError("重命名失败，请刷新后重试。");
    } finally {
      setPendingConversationActionId(null);
    }
  }

  async function archiveCurrentConversation(id: string) {
    setPendingConversationActionId(id);
    setConversationError(null);
    try {
      await archiveConversation(id);
      if (activeConversationId === id) {
        setActiveConversationId(null);
        clearActiveConversationId();
        chat.setMessages([]);
      }
      await refreshConversations();
    } catch {
      setConversationError("归档失败，请刷新后重试。");
    } finally {
      setPendingConversationActionId(null);
    }
  }

  async function send(text: string) {
    setChatError(null);
    await chat.sendMessage({ text });
  }

  function openReport(path: string) {
    openReports(path);
  }

  return (
    <div className="app-shell">
      <ConversationSidebar
        conversations={conversations}
        activeId={activeConversationId}
        onSelect={selectConversation}
        onCreate={startConversation}
        onDelete={removeConversation}
        onRename={renameCurrentConversation}
        onArchive={archiveCurrentConversation}
        onOpenReports={() => openReports()}
        pendingActionId={pendingConversationActionId}
      />
      <div className="workbench-grid">
        {conversationError ? <div className="floating-error">{conversationError}</div> : null}
        <button type="button" className="floating-settings-button" aria-label="系统配置" data-tooltip="系统配置" onClick={openSettings}>
          <Settings aria-hidden="true" size={18} strokeWidth={2.2} />
        </button>
        <ChatWorkspace messages={chat.messages} status={chat.status} error={chatError} runStatus={runStatus} onSend={send} onStop={chat.stop} />
        <div className="right-rail">
          <ToolTimeline runStatus={runStatus} events={toolEvents} />
          <ReportRail files={reports} current={currentReport} runStatus={runStatus} onOpen={openReport} onRefresh={refreshReports} />
        </div>
      </div>
      {reportWorkspaceOpen ? (
        <div className="workspace-overlay">
          <ReportWorkspace initialOpenPath={initialReportPath} onClose={closeWorkbenchOverlay} />
        </div>
      ) : null}
      {settingsOpen ? (
        <div className="settings-modal-backdrop" role="presentation" onMouseDown={closeWorkbenchOverlay}>
          <div className="settings-modal" role="dialog" aria-modal="true" aria-label="系统配置" onMouseDown={(event) => event.stopPropagation()}>
            <SettingsPage onClose={closeWorkbenchOverlay} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
