import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DefaultChatTransport } from "ai";
import { useChat } from "@ai-sdk/react";
import { AssistantRuntimeProvider } from "@assistant-ui/react";
import { useAISDKRuntime } from "@assistant-ui/react-ai-sdk";
import { Settings } from "lucide-react";
import { ChatWorkspace } from "../features/chat/ChatWorkspace";
import { ConversationSidebar } from "../features/conversations/ConversationSidebar";
import { deleteConversationLabel } from "../features/conversations/conversationActions";
import { selectCurrentReport } from "../features/reports/currentReport";
import { ReportRail } from "../features/reports/ReportRail";
import { ReportWorkspace } from "../features/reports/ReportWorkspace";
import { SettingsPage } from "../features/settings/SettingsPage";
import { archiveConversation, deleteConversation, getConversation, listConversations, renameConversation, type ConversationListItem } from "../api/conversations";
import { listArtifacts, type ArtifactSummary } from "../api/reports";
import { cancelRun as cancelPersistedRun } from "../api/runs";
import { getSettings } from "../api/settings";
import type { ChatExecutionOptions, ChatExecutionSelection, RunStatusData, ToolEventData, WorkbenchMessage } from "../types/workbench";
import { chooseConversationToRestore, clearActiveConversationId, readActiveConversationId, writeActiveConversationId } from "./activeConversationMemory";
import { buildWorkbenchUrl, parseWorkbenchLocation, type WorkbenchLocationState } from "./workbenchNavigation";

function persistedMessagesToUi(messages: Awaited<ReturnType<typeof getConversation>>["messages"]): WorkbenchMessage[] {
  return messages.map((message) => ({
    id: message.id,
    role: message.role,
    parts: [{ type: "text", text: message.content }],
  }));
}

function persistedRunToUi(run: Awaited<ReturnType<typeof getConversation>>["latestRun"]): RunStatusData | null {
  if (!run) return null;
  return {
    runId: run.id,
    status: run.status,
    provider: run.provider,
    model: run.model,
    reasoningEffort: run.reasoningEffort || undefined,
    durationMs: run.finishedAt ? run.finishedAt - run.startedAt : undefined,
    error: run.errorMessage || undefined,
  };
}

function workbenchMessageText(message: WorkbenchMessage): string {
  return message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("")
    .trim();
}

function lastUserMessageText(messages: WorkbenchMessage[]): string {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role !== "user") continue;
    const text = workbenchMessageText(message);
    if (text) return text;
  }
  return "";
}

export function AppShell() {
  const initialLocationState = useMemo(() => parseWorkbenchLocation(window.location.search), []);
  const [conversations, setConversations] = useState<ConversationListItem[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const activeConversationIdRef = useRef<string | null>(null);
  const [reports, setReports] = useState<ArtifactSummary[]>([]);
  const [reportRefreshStatus, setReportRefreshStatus] = useState<"idle" | "refreshing" | "updated" | "failed">("idle");
  const [reportArrivalStamp, setReportArrivalStamp] = useState(0);
  const [toolEvents, setToolEvents] = useState<ToolEventData[]>([]);
  const [runStatus, setRunStatus] = useState<RunStatusData | null>(null);
  const [pendingConversationActionId, setPendingConversationActionId] = useState<string | null>(null);
  const [conversationError, setConversationError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [executionOptions, setExecutionOptions] = useState<ChatExecutionOptions | null>(null);
  const [executionSelection, setExecutionSelection] = useState<ChatExecutionSelection | null>(null);
  const executionSelectionRef = useRef<ChatExecutionSelection | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(initialLocationState.settingsOpen);
  const [reportWorkspaceOpen, setReportWorkspaceOpen] = useState(initialLocationState.reportWorkspaceOpen);
  const [initialReportPath, setInitialReportPath] = useState<string | null>(initialLocationState.initialReportPath);

  const currentLocationState = useCallback((conversationId = activeConversationIdRef.current): WorkbenchLocationState => ({
    settingsOpen,
    reportWorkspaceOpen,
    initialReportPath,
    conversationId,
  }), [initialReportPath, reportWorkspaceOpen, settingsOpen]);

  function replaceWorkbenchLocation(state: WorkbenchLocationState) {
    window.history.replaceState({}, "", buildWorkbenchUrl(state));
  }

  const activateConversation = useCallback((id: string | null, options: { remember?: boolean } = {}) => {
    activeConversationIdRef.current = id;
    setActiveConversationId(id);
    if (options.remember === false) return;
    if (id) {
      writeActiveConversationId(id);
    } else {
      clearActiveConversationId();
    }
  }, []);

  const refreshConversations = useCallback(async () => {
    const items = await listConversations();
    setConversations(items);
    return items;
  }, []);

  const loadExecutionSettings = useCallback(async () => {
    const settings = await getSettings();
    const defaults = settings.defaults.providers.find((item) => item.provider === settings.provider.provider);
    if (settings.provider.provider !== "codex" || !defaults?.reasoningEfforts?.length) {
      executionSelectionRef.current = null;
      setExecutionSelection(null);
      setExecutionOptions(null);
      return;
    }

    const selection = {
      model: settings.provider.model || defaults.recommendedModels[0],
      reasoningEffort: settings.provider.reasoningEffort || defaults.defaultReasoningEffort || "xhigh",
    };
    executionSelectionRef.current = selection;
    setExecutionSelection(selection);
    setExecutionOptions({
      models: defaults.recommendedModels,
      reasoningEfforts: defaults.reasoningEfforts,
    });
  }, []);

  function changeExecutionSelection(selection: ChatExecutionSelection) {
    executionSelectionRef.current = selection;
    setExecutionSelection(selection);
  }

  const refreshReports = useCallback(async (options: { showStatus?: boolean; markArrival?: boolean } = {}) => {
    if (options.showStatus) setReportRefreshStatus("refreshing");
    try {
      const items = await listArtifacts();
      setReports(items);
      if (options.showStatus) {
        setReportRefreshStatus("updated");
        window.setTimeout(() => setReportRefreshStatus("idle"), 2200);
      }
      if (options.markArrival) {
        setReportArrivalStamp(Date.now());
      }
      return items;
    } catch (error) {
      if (options.showStatus) setReportRefreshStatus("failed");
      throw error;
    }
  }, []);

  useEffect(() => {
    if (reportArrivalStamp <= 0) return;
    const timer = window.setTimeout(() => setReportArrivalStamp(0), 3200);
    return () => window.clearTimeout(timer);
  }, [reportArrivalStamp]);

  async function applyConversationDetail(id: string, options: { remember?: boolean; updateUrl?: boolean } = {}) {
    const detail = await getConversation(id);
    activateConversation(id, { remember: options.remember !== false });
    if (options.updateUrl !== false) replaceWorkbenchLocation(currentLocationState(id));
    setToolEvents(detail.toolEvents || []);
    setRunStatus(persistedRunToUi(detail.latestRun));
    chat.setMessages(persistedMessagesToUi(detail.messages));
    return detail;
  }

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
          const conversationId = response.headers.get("x-conversation-id");
          if (conversationId) {
            activateConversation(conversationId);
            replaceWorkbenchLocation(currentLocationState(conversationId));
            refreshConversations().catch(() => undefined);
          }
          return response;
        },
        prepareSendMessagesRequest: ({ messages, body }) => ({
          body: {
            ...body,
            messages,
            conversationId: activeConversationIdRef.current,
            execution: executionSelectionRef.current || undefined,
          },
        }),
      }),
    [activateConversation, currentLocationState, refreshConversations],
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
          refreshReports({ showStatus: true, markArrival: true }).catch(() => undefined);
        }
      }
    },
    onFinish: async () => {
      const items = await listConversations();
      setConversations(items);
      const currentConversationId = activeConversationIdRef.current;
      if (currentConversationId) {
        writeActiveConversationId(currentConversationId);
      }
      await refreshReports();
    },
    onError: (error) => {
      console.error("[Workbench][ChatError]", error);
      setChatError(error.message || "聊天请求失败");
    },
  });
  const assistantRuntime = useAISDKRuntime(chat, { joinStrategy: "none" });
  const currentReport = useMemo(
    () => selectCurrentReport(chat.messages, reports, { conversationId: activeConversationId, runId: runStatus?.runId }),
    [activeConversationId, chat.messages, reports, runStatus?.runId],
  );
  const currentConversationReports = currentReport.matched ? currentReport.artifacts : [];
  const reportArrivalActive = reportArrivalStamp > 0;
  const reportConversationIds = useMemo(
    () => new Set(reports.map((artifact) => artifact.conversationId).filter((id): id is string => !!id)),
    [reports],
  );

  async function loadConversation(id: string, options: { remember?: boolean; updateUrl?: boolean } = {}) {
    setPendingConversationActionId(id);
    setConversationError(null);
    try {
      await applyConversationDetail(id, options);
    } catch {
      setConversationError("会话加载失败，请刷新后重试。");
    } finally {
      setPendingConversationActionId(null);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function restoreInitialConversation() {
      const items = await listConversations();
      if (cancelled) return;
      setConversations(items);
      const restoreId = chooseConversationToRestore(items, initialLocationState.conversationId || readActiveConversationId(), null);
      if (!restoreId) return;
      setPendingConversationActionId(restoreId);
      try {
        const detail = await applyConversationDetail(restoreId, {
          remember: !initialLocationState.conversationId,
          updateUrl: !initialLocationState.conversationId,
        });
        if (cancelled) return;
        if (initialLocationState.conversationId) replaceWorkbenchLocation({ ...initialLocationState, conversationId: restoreId });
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
    loadExecutionSettings().catch(() => undefined);
  }, [loadExecutionSettings]);

  useEffect(() => {
    if (!activeConversationId || runStatus?.status !== "running") return;
    let cancelled = false;
    const timer = window.setInterval(() => {
      const id = activeConversationIdRef.current;
      if (!id) return;
      getConversation(id)
        .then((detail) => {
          if (cancelled || activeConversationIdRef.current !== id) return;
          setToolEvents(detail.toolEvents || []);
          const nextRunStatus = persistedRunToUi(detail.latestRun);
          setRunStatus(nextRunStatus);
          chat.setMessages(persistedMessagesToUi(detail.messages));
          if (nextRunStatus?.status && nextRunStatus.status !== "running") {
            refreshConversations().catch(() => undefined);
            refreshReports({ showStatus: true, markArrival: true }).catch(() => undefined);
          }
        })
        .catch(() => undefined);
    }, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeConversationId, refreshConversations, refreshReports, runStatus?.status]);

  useEffect(() => {
    function syncFromLocation() {
      const next = parseWorkbenchLocation(window.location.search);
      setSettingsOpen(next.settingsOpen);
      setReportWorkspaceOpen(next.reportWorkspaceOpen);
      setInitialReportPath(next.initialReportPath);
      const nextConversationId = next.conversationId;
      if (nextConversationId && nextConversationId !== activeConversationIdRef.current) {
        loadConversation(nextConversationId, { remember: false, updateUrl: false }).catch(() => undefined);
      }
      if (!nextConversationId && activeConversationIdRef.current) {
        activateConversation(null, { remember: false });
        setToolEvents([]);
        setRunStatus(null);
        chat.setMessages([]);
      }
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
    navigateWorkbench({ settingsOpen: false, reportWorkspaceOpen: false, initialReportPath: null, conversationId: activeConversationIdRef.current });
  }

  function openReports(path: string | null = null) {
    navigateWorkbench({ settingsOpen: false, reportWorkspaceOpen: true, initialReportPath: path, conversationId: activeConversationIdRef.current });
  }

  function openSettings() {
    navigateWorkbench({ settingsOpen: true, reportWorkspaceOpen: false, initialReportPath: null, conversationId: activeConversationIdRef.current });
  }

  async function selectConversation(id: string) {
    await loadConversation(id);
  }

  async function startConversation() {
    activateConversation(null);
    replaceWorkbenchLocation({ settingsOpen: false, reportWorkspaceOpen: false, initialReportPath: null, conversationId: null });
    setSettingsOpen(false);
    setReportWorkspaceOpen(false);
    setInitialReportPath(null);
    setConversationError(null);
    setChatError(null);
    setToolEvents([]);
    setRunStatus(null);
    chat.setMessages([]);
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
        activateConversation(null);
        replaceWorkbenchLocation({ settingsOpen: false, reportWorkspaceOpen: false, initialReportPath: null, conversationId: null });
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
        activateConversation(null);
        replaceWorkbenchLocation({ settingsOpen: false, reportWorkspaceOpen: false, initialReportPath: null, conversationId: null });
        chat.setMessages([]);
      }
      await refreshConversations();
    } catch {
      setConversationError("归档失败，请刷新后重试。");
    } finally {
      setPendingConversationActionId(null);
    }
  }

  async function openConversationReports(id: string) {
    const selected = selectCurrentReport([], reports, { conversationId: id });
    const artifact = selected.artifacts[0];
    if (!artifact) return;
    if (activeConversationIdRef.current !== id) {
      await loadConversation(id);
    }
    openReports(artifact.mainPath);
  }

  async function send(text: string) {
    setChatError(null);
    await chat.sendMessage({ text });
  }

  async function retryLastMessage() {
    if (runStatus?.status === "running") return;
    const text = lastUserMessageText(chat.messages);
    if (!text) {
      setChatError("没有可重试的上一条用户消息。");
      return;
    }
    await send(text);
  }

  async function stopCurrentRun() {
    setChatError(null);
    if (chat.status === "submitted" || chat.status === "streaming") {
      chat.stop();
    }
    if (runStatus?.status !== "running") return;

    try {
      const result = await cancelPersistedRun(runStatus.runId);
      setRunStatus(persistedRunToUi(result.run));
      const currentConversationId = activeConversationIdRef.current;
      if (currentConversationId) {
        const detail = await getConversation(currentConversationId);
        setToolEvents(detail.toolEvents || []);
        setRunStatus(persistedRunToUi(detail.latestRun));
        chat.setMessages(persistedMessagesToUi(detail.messages));
      }
      await refreshConversations();
    } catch {
      setChatError("停止运行失败，请稍后重试。");
    }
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
        onOpenConversationReports={openConversationReports}
        reportConversationIds={reportConversationIds}
        currentReportCount={currentConversationReports.length}
        reportArrivalActive={reportArrivalActive}
        pendingActionId={pendingConversationActionId}
      />
      <div className="workbench-grid">
        {conversationError ? <div className="floating-error">{conversationError}</div> : null}
        <button type="button" className="floating-settings-button" aria-label="系统配置" data-tooltip="系统配置" onClick={openSettings}>
          <Settings aria-hidden="true" size={18} strokeWidth={2.2} />
        </button>
        <AssistantRuntimeProvider runtime={assistantRuntime}>
          <ChatWorkspace
            messages={chat.messages}
            status={chat.status}
            error={chatError}
            runStatus={runStatus}
            toolEvents={toolEvents}
            executionOptions={executionOptions}
            executionSelection={executionSelection}
            onExecutionChange={changeExecutionSelection}
            onSend={send}
            onStop={stopCurrentRun}
            onRetry={retryLastMessage}
            assistantUiRuntime
          />
        </AssistantRuntimeProvider>
        <div className="right-rail">
          <ReportRail
            files={reports}
            current={currentReport}
            runStatus={runStatus}
            refreshStatus={reportRefreshStatus}
            arrivalActive={reportArrivalActive}
            onOpen={openReport}
            onRefresh={() => refreshReports({ showStatus: true }).catch(() => undefined)}
          />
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
            <SettingsPage onClose={closeWorkbenchOverlay} onProviderSaved={loadExecutionSettings} />
          </div>
        </div>
      ) : null}
    </div>
  );
}
