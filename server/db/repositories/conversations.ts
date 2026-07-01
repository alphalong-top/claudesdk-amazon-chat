import crypto from "node:crypto";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { db } from "../client.js";
import { conversations, messages } from "../schema.js";

export type ConversationStatus = "active" | "archived" | "deleted";
export type MessageRole = "user" | "assistant" | "system";

export interface ConversationDto {
  id: string;
  title: string;
  status: ConversationStatus;
  createdAt: number;
  updatedAt: number;
}

export interface MessageDto {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  metadata: Record<string, unknown>;
  createdAt: number;
}

export interface ConversationDetailDto extends ConversationDto {
  messages: MessageDto[];
}

export interface AppendMessageInput {
  conversationId: string;
  role: MessageRole;
  content: string;
  metadata?: Record<string, unknown>;
}

export interface UpsertMessageInput extends AppendMessageInput {
  id: string;
}

const now = () => new Date();
const id = () => crypto.randomUUID();

function toTimestamp(value: Date | number): number {
  return value instanceof Date ? value.getTime() : value;
}

function toConversationDto(row: typeof conversations.$inferSelect): ConversationDto {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    createdAt: toTimestamp(row.createdAt),
    updatedAt: toTimestamp(row.updatedAt),
  };
}

function toMessageDto(row: typeof messages.$inferSelect): MessageDto {
  return {
    id: row.id,
    conversationId: row.conversationId,
    role: row.role,
    content: row.content,
    metadata: JSON.parse(row.metadataJson || "{}"),
    createdAt: toTimestamp(row.createdAt),
  };
}

export function createConversation(input: { title?: string } = {}): ConversationDto {
  const row = {
    id: id(),
    title: input.title || "新会话",
    status: "active" as const,
    createdAt: now(),
    updatedAt: now(),
  };
  db.insert(conversations).values(row).run();
  return toConversationDto(row);
}

export function listConversations(options: { includeArchived?: boolean } = {}): ConversationDto[] {
  const rows = db
    .select()
    .from(conversations)
    .where(options.includeArchived ? ne(conversations.status, "deleted") : eq(conversations.status, "active"))
    .orderBy(desc(conversations.updatedAt))
    .all();
  return rows.map(toConversationDto);
}

export function getConversation(conversationId: string): ConversationDetailDto | null {
  const conversation = db.select().from(conversations).where(eq(conversations.id, conversationId)).get();
  if (!conversation || conversation.status === "deleted") return null;
  const rows = db
    .select()
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(asc(messages.createdAt))
    .all();
  return { ...toConversationDto(conversation), messages: rows.map(toMessageDto) };
}

export function renameConversation(conversationId: string, title: string): ConversationDto {
  db.update(conversations).set({ title, updatedAt: now() }).where(eq(conversations.id, conversationId)).run();
  const row = db.select().from(conversations).where(eq(conversations.id, conversationId)).get();
  if (!row) throw new Error("Conversation not found");
  return toConversationDto(row);
}

export function archiveConversation(conversationId: string): void {
  db.update(conversations).set({ status: "archived", updatedAt: now() }).where(eq(conversations.id, conversationId)).run();
}

export function deleteConversation(conversationId: string): void {
  db.update(conversations).set({ status: "deleted", updatedAt: now() }).where(eq(conversations.id, conversationId)).run();
}

export function appendMessage(input: AppendMessageInput): MessageDto {
  const row = {
    id: id(),
    conversationId: input.conversationId,
    role: input.role,
    content: input.content,
    metadataJson: JSON.stringify(input.metadata || {}),
    createdAt: now(),
  };
  db.insert(messages).values(row).run();
  db.update(conversations).set({ updatedAt: now() }).where(eq(conversations.id, input.conversationId)).run();
  return toMessageDto(row);
}

export function upsertMessage(input: UpsertMessageInput): MessageDto {
  const existing = db
    .select()
    .from(messages)
    .where(and(eq(messages.id, input.id), eq(messages.conversationId, input.conversationId)))
    .get();
  const conflictingMessage = existing ? null : db.select().from(messages).where(eq(messages.id, input.id)).get();
  if (conflictingMessage) throw new Error("Message id belongs to a different conversation");
  const updatedAt = now();

  if (existing) {
    db.update(messages)
      .set({
        content: input.content,
        metadataJson: JSON.stringify(input.metadata || {}),
      })
      .where(and(eq(messages.id, input.id), eq(messages.conversationId, input.conversationId)))
      .run();
    db.update(conversations).set({ updatedAt }).where(eq(conversations.id, input.conversationId)).run();
  } else {
    db.insert(messages)
      .values({
        id: input.id,
        conversationId: input.conversationId,
        role: input.role,
        content: input.content,
        metadataJson: JSON.stringify(input.metadata || {}),
        createdAt: updatedAt,
      })
      .run();
    db.update(conversations).set({ updatedAt }).where(eq(conversations.id, input.conversationId)).run();
  }

  const row = db
    .select()
    .from(messages)
    .where(and(eq(messages.id, input.id), eq(messages.conversationId, input.conversationId)))
    .get();
  if (!row) throw new Error("Message not found after upsert");
  return toMessageDto(row);
}
