import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const conversations = sqliteTable("conversations", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  status: text("status", { enum: ["active", "archived", "deleted"] }).notNull().default("active"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch('subsec') * 1000)`),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch('subsec') * 1000)`),
});

export const messages = sqliteTable("messages", {
  id: text("id").primaryKey(),
  conversationId: text("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  role: text("role", { enum: ["user", "assistant", "system"] }).notNull(),
  content: text("content").notNull().default(""),
  metadataJson: text("metadata_json").notNull().default("{}"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch('subsec') * 1000)`),
}, (table) => [
  index("idx_messages_conversation").on(table.conversationId, table.createdAt),
]);

export const runs = sqliteTable("runs", {
  id: text("id").primaryKey(),
  conversationId: text("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  model: text("model").notNull(),
  reasoningEffort: text("reasoning_effort"),
  status: text("status", { enum: ["running", "completed", "failed", "cancelled"] }).notNull().default("running"),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch('subsec') * 1000)`),
  finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
  errorMessage: text("error_message"),
}, (table) => [
  index("idx_runs_conversation").on(table.conversationId, table.startedAt),
]);

export const toolEvents = sqliteTable("tool_events", {
  id: text("id").primaryKey(),
  runId: text("run_id").notNull().references(() => runs.id, { onDelete: "cascade" }),
  conversationId: text("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  kind: text("kind", { enum: ["bash", "mcp", "web", "file", "system", "artifact"] }).notNull(),
  status: text("status", { enum: ["running", "done", "failed"] }).notNull().default("running"),
  inputPreviewJson: text("input_preview_json").notNull().default("{}"),
  outputPreview: text("output_preview"),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch('subsec') * 1000)`),
  finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
}, (table) => [
  index("idx_tool_events_run").on(table.runId, table.startedAt),
]);

export const artifacts = sqliteTable("artifacts", {
  id: text("id").primaryKey(),
  conversationId: text("conversation_id").references(() => conversations.id, { onDelete: "set null" }),
  runId: text("run_id").references(() => runs.id, { onDelete: "set null" }),
  type: text("type", { enum: ["report", "dashboard", "data", "source", "csv", "log", "other"] }).notNull(),
  reportKind: text("report_kind"),
  title: text("title").notNull(),
  rootDir: text("root_dir").notNull(),
  mainPath: text("main_path").notNull(),
  metadataJson: text("metadata_json").notNull().default("{}"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch('subsec') * 1000)`),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch('subsec') * 1000)`),
}, (table) => [
  uniqueIndex("uq_artifacts_main_path").on(table.mainPath),
]);

export const artifactFiles = sqliteTable("artifact_files", {
  id: text("id").primaryKey(),
  artifactId: text("artifact_id").notNull().references(() => artifacts.id, { onDelete: "cascade" }),
  path: text("path").notNull(),
  role: text("role", { enum: ["main", "dashboard", "data", "raw", "evidence", "attachment"] }).notNull(),
  mediaType: text("media_type").notNull(),
  sizeBytes: integer("size_bytes").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch('subsec') * 1000)`),
}, (table) => [
  uniqueIndex("uq_artifact_files_path").on(table.artifactId, table.path),
]);

export const evidenceLinks = sqliteTable("evidence_links", {
  id: text("id").primaryKey(),
  artifactId: text("artifact_id").notNull().references(() => artifacts.id, { onDelete: "cascade" }),
  claimId: text("claim_id").notNull(),
  claimText: text("claim_text").notNull(),
  claimKind: text("claim_kind", { enum: ["source_data", "computed_metric", "agent_judgment"] }).notNull(),
  sourceFilePath: text("source_file_path").notNull(),
  jsonPath: text("json_path"),
  rowSelectorJson: text("row_selector_json").notNull().default("{}"),
  quote: text("quote"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch('subsec') * 1000)`),
}, (table) => [
  index("idx_evidence_claim").on(table.artifactId, table.claimId),
]);

export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  valueJson: text("value_json").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch('subsec') * 1000)`),
});

export const secretConfigs = sqliteTable("secret_configs", {
  key: text("key").primaryKey(),
  encryptedValue: text("encrypted_value").notNull(),
  iv: text("iv").notNull(),
  authTag: text("auth_tag").notNull(),
  preview: text("preview").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch('subsec') * 1000)`),
});
