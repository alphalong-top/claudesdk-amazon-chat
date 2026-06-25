import type { ConversationListItem } from "../api/conversations";

const STORAGE_KEY = "amazonchat.activeConversationId";

type ConversationStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): ConversationStorage | null {
  try {
    return typeof window !== "undefined" ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function readActiveConversationId(storage: ConversationStorage | null = browserStorage()): string | null {
  if (!storage) return null;
  try {
    return storage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function writeActiveConversationId(id: string, storage: ConversationStorage | null = browserStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(STORAGE_KEY, id);
  } catch {
    // Ignore storage failures; the persisted conversation remains server-side.
  }
}

export function clearActiveConversationId(storage: ConversationStorage | null = browserStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
}

export function chooseConversationToRestore(
  conversations: ConversationListItem[],
  rememberedId: string | null,
  currentId: string | null,
): string | null {
  if (currentId && conversations.some((item) => item.id === currentId)) return currentId;
  if (rememberedId && conversations.some((item) => item.id === rememberedId)) return rememberedId;
  return conversations[0]?.id || null;
}
