import type { RunStatusData, ToolEventData } from "../types/workbench";

export interface ConversationListItem {
  id: string;
  title: string;
  status: "active" | "archived" | "deleted";
  createdAt: number;
  updatedAt: number;
}

export interface PersistedMessage {
  id: string;
  conversationId: string;
  role: "user" | "assistant" | "system";
  content: string;
  metadata: Record<string, unknown>;
  createdAt: number;
}

export interface ConversationDetail extends ConversationListItem {
  messages: PersistedMessage[];
  latestRun?: {
    id: string;
    conversationId: string;
    provider: string;
    model: string;
    reasoningEffort: string | null;
    status: RunStatusData["status"];
    startedAt: number;
    finishedAt: number | null;
    errorMessage: string | null;
  } | null;
  toolEvents?: Array<ToolEventData & { conversationId?: string }>;
}

export async function listConversations(): Promise<ConversationListItem[]> {
  const res = await fetch("/api/conversations");
  if (!res.ok) throw new Error("Failed to load conversations");
  return res.json();
}

export async function createConversation(title = "新会话"): Promise<ConversationListItem> {
  const res = await fetch("/api/conversations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });
  if (!res.ok) throw new Error("Failed to create conversation");
  return res.json();
}

export async function getConversation(id: string): Promise<ConversationDetail> {
  const res = await fetch(`/api/conversations/${id}`);
  if (!res.ok) throw new Error("Failed to load conversation");
  return res.json();
}

export async function renameConversation(id: string, title: string): Promise<ConversationListItem> {
  const res = await fetch(`/api/conversations/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
  });
  if (!res.ok) throw new Error("Failed to rename conversation");
  return res.json();
}

export async function archiveConversation(id: string): Promise<void> {
  const res = await fetch(`/api/conversations/${id}/archive`, { method: "POST" });
  if (!res.ok) throw new Error("Failed to archive conversation");
}

export async function deleteConversation(id: string, deleteArtifacts = false): Promise<void> {
  const res = await fetch(`/api/conversations/${id}?deleteArtifacts=${deleteArtifacts ? "true" : "false"}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete conversation");
}
