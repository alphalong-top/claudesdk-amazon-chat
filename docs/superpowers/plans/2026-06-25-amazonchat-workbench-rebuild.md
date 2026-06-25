# AmazonChat Workbench Rebuild Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild AmazonChat into a modern persisted research workbench with a mature AI chat streaming stack, configurable encrypted provider credentials, removable conversation history, report/artifact workspace, and auditable evidence links from AI conclusions back to source data.

**Architecture:** Keep the current TypeScript/Express/Codex SDK backend and do not migrate to Go in this phase. Replace the custom WebSocket protocol with AI SDK UI message streaming, use assistant-ui for the chat runtime/UI layer, persist conversations and settings in SQLite through Drizzle, and treat reports as first-class artifacts with provenance/evidence metadata.

**Tech Stack:** React 18, Vite, Tailwind CSS 4, assistant-ui, AI SDK UI, Express, Drizzle ORM, SQLite via better-sqlite3, AES-256-GCM secret encryption, TanStack Table, react-resizable-panels, react-markdown + remark-gfm.

**Implementation note (2026-06-25):** The shipped workbench uses AI SDK UI message streaming (`useChat`, `DefaultChatTransport`, `createUIMessageStream`) with a custom domain-specific React UI instead of assistant-ui primitives. This was the practical integration path for separating chat, run timeline, report packages, source data, and evidence panels. Legacy standalone report preview files (`src/reportPreview.ts`, `src/features/reports/reportTree.ts`, `src/types.ts`) were removed after the artifact workbench became the only frontend report entry. Historical task snippets below may still mention those draft files; treat the current code and the shorter report/settings plan as authoritative.

## Global Constraints

- Do not migrate the web backend to Go in this plan; keep TypeScript/Express because the project depends on the TypeScript Codex SDK path.
- Replace the existing custom `/ws` chat path with a mature `/api/chat` streaming path built on AI SDK UI message streams.
- Keep the old `/ws` path only during migration; remove it after the new chat path is verified.
- Persist conversations, messages, runs, tool events, artifacts, evidence links, and system settings.
- Conversations must support restore, rename, archive, delete, and delete-with-artifacts.
- Provider and Sorftime MCP secrets may be entered in the frontend but must be encrypted at rest on the backend.
- Frontend must only receive `hasSecret` and masked previews; never return stored secret values.
- Runtime secret injection must happen server-side only; do not place secrets in agent prompts, tool logs, or frontend payloads.
- `.env`, `.mcp.json`, and `.codex/config.toml` remain local fallback sources only; database-enabled settings take precedence.
- Main chat must not display raw Bash/MCP JSON by default; tool events belong in a run timeline or folded tool UI.
- Reports must distinguish source data, script-computed metrics, and AI judgments.
- Report conclusions that are AI judgments must link to evidence anchors that open the relevant raw/source data.
- Follow the existing supported report directories: `reports/`, `review-analysis-reports/`, `category-reports/`, `keyword-reports/`, `product-research-reports/`.
- Run `npm run typecheck` and `npm run build` after TypeScript/frontend/server changes.

## External References

- AI SDK `useChat` manages streaming chat state and UI updates: https://ai-sdk.dev/docs/reference/ai-sdk-ui/use-chat
- AI SDK `createUIMessageStream` creates readable UI message streams with message merging, errors, and finish callbacks: https://ai-sdk.dev/docs/reference/ai-sdk-ui/create-ui-message-stream
- assistant-ui AI SDK runtime integration can wrap an AI SDK `useChat` instance: https://www.assistant-ui.com/docs/runtimes/ai-sdk/overview
- assistant-ui tool UI supports custom rendering for tool parts: https://www.assistant-ui.com/docs/tools/tool-ui
- Drizzle supports SQLite drivers and migration generation: https://orm.drizzle.team/docs/get-started/sqlite-new and https://orm.drizzle.team/docs/migrations
- react-resizable-panels provides resizable panel groups for the workbench layout: https://github.com/bvaughn/react-resizable-panels

---

## File Structure

### New Backend Files

- `drizzle.config.ts`: Drizzle migration configuration.
- `server/db/schema.ts`: SQLite schema for conversations, messages, runs, tool events, artifacts, evidence links, app settings, and encrypted secrets.
- `server/db/client.ts`: SQLite connection and Drizzle database export.
- `server/db/migrate.ts`: migration runner used by startup and scripts.
- `server/db/repositories/conversations.ts`: persistence operations for conversations and messages.
- `server/db/repositories/runs.ts`: persistence operations for agent runs and tool events.
- `server/db/repositories/artifacts.ts`: persistence operations for report/artifact records and evidence links.
- `server/db/repositories/settings.ts`: persistence operations for provider and Sorftime settings.
- `server/security/crypto.ts`: AES-256-GCM secret encryption/decryption and secret preview generation.
- `server/settings/defaults.ts`: default provider definitions, default model options, and fallback resolution rules.
- `server/settings/runtime-config.ts`: resolves runtime config from database first, then `.env`, `.mcp.json`, and `.codex/config.toml`.
- `server/agent-ui/events.ts`: app-specific UI message data part types.
- `server/agent-ui/codex-event-adapter.ts`: converts `AgentMessage` and Codex tool events into AI SDK UI message stream writes.
- `server/agent-ui/chat-route.ts`: Express route handler for `POST /api/chat`.
- `server/routes/conversations.ts`: REST endpoints for listing, creating, restoring, renaming, archiving, and deleting conversations.
- `server/routes/settings.ts`: REST endpoints for reading, saving, testing, and deleting provider/Sorftime settings.
- `server/routes/reports.ts`: REST endpoints for artifact/report listing, detail, source file, and evidence anchors.
- `server/reports/scan.ts`: report directory scanner that produces normalized artifact candidates.
- `server/reports/ingest.ts`: report ingestion service that records reports and files as artifacts.
- `server/reports/evidence.ts`: evidence manifest parser and fallback evidence inference.
- `server/types/api.ts`: shared API DTOs used by server and frontend.

### Modified Backend Files

- `package.json`: add AI SDK, assistant-ui, Drizzle, SQLite, table/layout/markdown dependencies and scripts.
- `server/index.ts`: install new routers, initialize database, keep static report serving, and deprecate `/ws`.
- `server/agent-client.ts`: accept runtime config per run and expose run lifecycle hooks.
- `server/agents/codex-agent.ts`: remove synthetic `Codex { provider, model }` tool message from user-visible stream, accept runtime config, and emit normalized metadata.
- `server/agents/provider.ts`: resolve provider health from database-backed settings with `.env` fallback.
- `server/agents/types.ts`: add richer tool event statuses and artifact event metadata.
- `server/logger.ts`: add redaction for secrets and MCP URLs with key query parameters.

### New Frontend Files

- `src/app/AppShell.tsx`: top-level workbench layout.
- `src/app/routes.tsx`: route selection between workbench, report reader, and settings.
- `src/api/client.ts`: typed fetch helpers.
- `src/api/chatTransport.ts`: AI SDK/assistant-ui transport for `/api/chat`.
- `src/api/conversations.ts`: conversation CRUD client.
- `src/api/settings.ts`: settings CRUD/test client.
- `src/api/reports.ts`: report/artifact/evidence client.
- `src/features/chat/ChatWorkspace.tsx`: central chat workspace using assistant-ui.
- `src/features/chat/ToolTimeline.tsx`: right-side run timeline.
- `src/features/chat/toolRenderers.tsx`: custom UI for Bash, MCP, FileChange, WebSearch, Artifact, and error events.
- `src/features/conversations/ConversationSidebar.tsx`: conversation list, rename, archive, delete.
- `src/features/settings/SettingsPage.tsx`: provider and Sorftime MCP configuration UI.
- `src/features/reports/ReportWorkspace.tsx`: report/artifact explorer and reader.
- `src/features/reports/ReportList.tsx`: report list with filters.
- `src/features/reports/ReportReader.tsx`: Markdown/HTML/JSON/CSV report renderer.
- `src/features/reports/EvidenceDrawer.tsx`: evidence viewer that jumps to source rows/JSON paths.
- `src/features/reports/SourceDataViewer.tsx`: JSON/CSV/source file renderer.
- `src/features/reports/provenance.ts`: helpers for source/computed/AI judgment badges.
- `src/features/layout/ResizableWorkbench.tsx`: panel group layout.
- `src/lib/formatToolEvent.ts`: safe summaries for tool events.
- `src/lib/jsonPath.ts`: basic JSON path lookup for source evidence.
- `src/lib/redaction.ts`: frontend defensive redaction helpers.
- `src/styles/theme.css`: design tokens for the new workbench.

### Modified Frontend Files

- `src/App.tsx`: shrink to routing bootstrap, then delete legacy inline components after migration.
- `src/main.tsx`: import new theme and route shell.
- `src/index.css`: keep Tailwind import and global reset, move product styling to feature CSS/tokens.
- `src/types.ts`: replace ad hoc `WSMessage` with typed API and UI message data types.
- `src/reportPreview.ts`: integrate into report workspace or remove after replacement.
- `src/hooks/useWebSocket.ts`: remove after `/api/chat` is live.

### New Test Files

- `server/security/crypto.test.ts`
- `server/settings/runtime-config.test.ts`
- `server/db/repositories/conversations.test.ts`
- `server/agent-ui/codex-event-adapter.test.ts`
- `server/reports/ingest.test.ts`
- `server/reports/evidence.test.ts`
- `src/lib/formatToolEvent.test.ts`
- `src/lib/jsonPath.test.ts`
- `src/features/reports/provenance.test.ts`
- `src/features/conversations/conversationActions.test.ts`

---

## Task 1: Install Dependencies And Project Scripts

**Files:**
- Modify: `package.json`
- Create: `drizzle.config.ts`

**Interfaces:**
- Produces scripts: `db:generate`, `db:migrate`, `db:studio`, `test:unit`
- Produces dependencies consumed by later tasks: `ai`, `@ai-sdk/react`, `@assistant-ui/react`, `@assistant-ui/react-ai-sdk`, `drizzle-orm`, `drizzle-kit`, `better-sqlite3`, `@types/better-sqlite3`, `remark-gfm`, `@tanstack/react-table`, `react-resizable-panels`

- [ ] **Step 1: Add dependencies**

Run:

```bash
npm install ai @ai-sdk/react @assistant-ui/react @assistant-ui/react-ai-sdk drizzle-orm better-sqlite3 remark-gfm @tanstack/react-table react-resizable-panels
npm install -D drizzle-kit @types/better-sqlite3
```

Expected: `package.json` and `package-lock.json` update without install errors.

- [ ] **Step 2: Add package scripts**

Modify `package.json` scripts to include:

```json
{
  "scripts": {
    "dev": "concurrently \"npm run dev:server\" \"npm run dev:client\"",
    "dev:server": "tsx watch server/index.ts",
    "dev:client": "vite",
    "build": "vite build && tsc -p tsconfig.server.json",
    "start": "node dist/server/index.js",
    "typecheck": "tsc --noEmit",
    "build:cloudflare": "vite build && cd cloudflare && npm install",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "tsx server/db/migrate.ts",
    "db:studio": "drizzle-kit studio",
    "test:unit": "tsx --test server/**/*.test.ts src/**/*.test.ts"
  }
}
```

- [ ] **Step 3: Create Drizzle config**

Create `drizzle.config.ts`:

```ts
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./server/db/schema.ts",
  out: "./server/db/migrations",
  dialect: "sqlite",
  dbCredentials: {
    url: process.env.DATABASE_URL || "./amazonchat.db",
  },
});
```

- [ ] **Step 4: Verify scripts parse**

Run:

```bash
npm run typecheck
```

Expected: TypeScript may fail only if imports from not-yet-created files are referenced. At this task stage, no new imports should exist, so expected result is PASS.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json drizzle.config.ts
git commit -m "chore: add workbench persistence dependencies"
```

---

## Task 2: Add SQLite Schema And Migration Runner

**Files:**
- Create: `server/db/schema.ts`
- Create: `server/db/client.ts`
- Create: `server/db/migrate.ts`

**Interfaces:**
- Produces tables: `conversations`, `messages`, `runs`, `tool_events`, `artifacts`, `artifact_files`, `evidence_links`, `app_settings`, `secret_configs`
- Produces `db` export from `server/db/client.ts`
- Produces `runMigrations(): void` from `server/db/migrate.ts`

- [ ] **Step 1: Create schema**

Create `server/db/schema.ts`:

```ts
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
}, (table) => ({
  conversationIdx: index("idx_messages_conversation").on(table.conversationId, table.createdAt),
}));

export const runs = sqliteTable("runs", {
  id: text("id").primaryKey(),
  conversationId: text("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  provider: text("provider").notNull(),
  model: text("model").notNull(),
  status: text("status", { enum: ["running", "completed", "failed", "cancelled"] }).notNull().default("running"),
  startedAt: integer("started_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch('subsec') * 1000)`),
  finishedAt: integer("finished_at", { mode: "timestamp_ms" }),
  errorMessage: text("error_message"),
}, (table) => ({
  conversationIdx: index("idx_runs_conversation").on(table.conversationId, table.startedAt),
}));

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
}, (table) => ({
  runIdx: index("idx_tool_events_run").on(table.runId, table.startedAt),
}));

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
}, (table) => ({
  mainPathIdx: uniqueIndex("uq_artifacts_main_path").on(table.mainPath),
}));

export const artifactFiles = sqliteTable("artifact_files", {
  id: text("id").primaryKey(),
  artifactId: text("artifact_id").notNull().references(() => artifacts.id, { onDelete: "cascade" }),
  path: text("path").notNull(),
  role: text("role", { enum: ["main", "dashboard", "data", "raw", "evidence", "attachment"] }).notNull(),
  mediaType: text("media_type").notNull(),
  sizeBytes: integer("size_bytes").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch('subsec') * 1000)`),
}, (table) => ({
  artifactPathIdx: uniqueIndex("uq_artifact_files_path").on(table.artifactId, table.path),
}));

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
}, (table) => ({
  claimIdx: index("idx_evidence_claim").on(table.artifactId, table.claimId),
}));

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
```

- [ ] **Step 2: Create DB client**

Create `server/db/client.ts`:

```ts
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema.js";

const dbPath = process.env.DATABASE_URL || "./amazonchat.db";
const sqlite = new Database(dbPath);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite, { schema });
export type AppDb = typeof db;
```

- [ ] **Step 3: Create migration runner**

Create `server/db/migrate.ts`:

```ts
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { db } from "./client.js";

export function runMigrations() {
  migrate(db, { migrationsFolder: "server/db/migrations" });
}

if (import.meta.url === `file://${process.argv[1]}`) {
  runMigrations();
  console.log("Database migrations complete");
}
```

- [ ] **Step 4: Generate and run migration**

Run:

```bash
npm run db:generate
npm run db:migrate
```

Expected: a migration appears under `server/db/migrations/` and `amazonchat.db` is created locally.

- [ ] **Step 5: Verify**

Run:

```bash
npm run typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add drizzle.config.ts server/db package.json package-lock.json
git commit -m "feat: add persisted workbench database"
```

---

## Task 3: Add Secret Encryption And Runtime Settings Resolution

**Files:**
- Create: `server/security/crypto.ts`
- Create: `server/security/crypto.test.ts`
- Create: `server/settings/defaults.ts`
- Create: `server/settings/runtime-config.ts`
- Create: `server/settings/runtime-config.test.ts`
- Modify: `server/logger.ts`

**Interfaces:**
- Produces `encryptSecret(value: string, key: string): EncryptedSecret`
- Produces `decryptSecret(secret: EncryptedSecret, key: string): string`
- Produces `credentialPreview(value: string): string`
- Produces `getRuntimeConfig(): Promise<RuntimeConfig>`
- Consumes `secret_configs` and `app_settings`

- [ ] **Step 1: Write encryption test**

Create `server/security/crypto.test.ts`:

```ts
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { credentialPreview, decryptSecret, encryptSecret, normalizeEncryptionKey } from "./crypto.js";

test("encryptSecret round-trips without storing plaintext", () => {
  const key = normalizeEncryptionKey("0123456789abcdef0123456789abcdef");
  const encrypted = encryptSecret("sk-test-secret-123456", key);

  assert.notEqual(encrypted.encryptedValue.includes("sk-test"), true);
  assert.equal(decryptSecret(encrypted, key), "sk-test-secret-123456");
});

test("credentialPreview masks middle characters", () => {
  assert.equal(credentialPreview("sk-proj-abcdef1234567890"), "sk-pro...7890");
  assert.equal(credentialPreview("short"), "***");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
npx tsx --test server/security/crypto.test.ts
```

Expected: FAIL because `server/security/crypto.ts` does not exist.

- [ ] **Step 3: Implement crypto helpers**

Create `server/security/crypto.ts`:

```ts
import crypto from "node:crypto";

export interface EncryptedSecret {
  encryptedValue: string;
  iv: string;
  authTag: string;
}

export function normalizeEncryptionKey(raw: string): Buffer {
  if (!raw) throw new Error("APP_ENCRYPTION_KEY is required");
  if (/^[a-f0-9]{64}$/i.test(raw)) return Buffer.from(raw, "hex");
  if (raw.length === 32) return Buffer.from(raw, "utf8");
  const decoded = Buffer.from(raw, "base64");
  if (decoded.length === 32) return decoded;
  throw new Error("APP_ENCRYPTION_KEY must be 32 utf8 chars, 64 hex chars, or 32 bytes base64");
}

export function encryptSecret(value: string, key: Buffer): EncryptedSecret {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return {
    encryptedValue: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
  };
}

export function decryptSecret(secret: EncryptedSecret, key: Buffer): string {
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(secret.iv, "base64"));
  decipher.setAuthTag(Buffer.from(secret.authTag, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(secret.encryptedValue, "base64")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

export function credentialPreview(value: string, front = 6, back = 4): string {
  if (!value || value.length <= front + back) return "***";
  return `${value.slice(0, front)}...${value.slice(-back)}`;
}

export function redactSecretText(value: string): string {
  return value
    .replace(/(key=)[^&\s"']+/gi, "$1[REDACTED]")
    .replace(/(sk-[A-Za-z0-9_-]{8,})/g, "[REDACTED_API_KEY]")
    .replace(/(SORFTIME_MCP_KEY=)[^\s]+/g, "$1[REDACTED]");
}
```

- [ ] **Step 4: Run crypto test**

Run:

```bash
npx tsx --test server/security/crypto.test.ts
```

Expected: PASS.

- [ ] **Step 5: Add provider defaults**

Create `server/settings/defaults.ts`:

```ts
export interface ProviderDefault {
  provider: "codex" | "claude";
  label: string;
  defaultBaseUrl?: string;
  recommendedModels: string[];
}

export const PROVIDER_DEFAULTS: ProviderDefault[] = [
  {
    provider: "codex",
    label: "Codex / OpenAI",
    defaultBaseUrl: "https://api.openai.com/v1",
    recommendedModels: ["gpt-5.4", "gpt-5", "gpt-5-mini"],
  },
  {
    provider: "claude",
    label: "Claude Compatible",
    defaultBaseUrl: "https://api.anthropic.com/v1",
    recommendedModels: ["claude-3-5-sonnet-latest"],
  },
];

export const PROVIDER_DEFAULT_MAP = Object.fromEntries(PROVIDER_DEFAULTS.map((item) => [item.provider, item]));
```

- [ ] **Step 6: Add runtime config resolution test**

Create `server/settings/runtime-config.test.ts`:

```ts
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { resolveRuntimeConfigFromSources } from "./runtime-config.js";

test("database settings win over environment fallback", () => {
  const config = resolveRuntimeConfigFromSources({
    dbSettings: {
      provider: "codex",
      model: "gpt-5.4",
      baseUrl: "https://db.example/v1",
      providerApiKey: "db-key",
      sorftimeMcpKey: "db-mcp-key",
    },
    env: {
      OPENAI_API_KEY: "env-key",
      CODEX_MODEL: "env-model",
      SORFTIME_MCP_KEY: "env-mcp-key",
    },
  });

  assert.equal(config.provider, "codex");
  assert.equal(config.model, "gpt-5.4");
  assert.equal(config.providerApiKey, "db-key");
  assert.equal(config.sorftimeMcpKey, "db-mcp-key");
});

test("environment is fallback when database settings are absent", () => {
  const config = resolveRuntimeConfigFromSources({
    dbSettings: {},
    env: {
      OPENAI_API_KEY: "env-key",
      CODEX_MODEL: "gpt-5.4",
      OPENAI_BASE_URL: "https://api.openai.com/v1",
      SORFTIME_MCP_KEY: "env-mcp-key",
    },
  });

  assert.equal(config.providerApiKey, "env-key");
  assert.equal(config.model, "gpt-5.4");
  assert.equal(config.sorftimeMcpKey, "env-mcp-key");
});
```

- [ ] **Step 7: Implement runtime config resolver**

Create `server/settings/runtime-config.ts`:

```ts
import { eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { appSettings, secretConfigs } from "../db/schema.js";
import { decryptSecret, normalizeEncryptionKey } from "../security/crypto.js";

export interface RuntimeConfig {
  provider: "codex" | "claude";
  model: string;
  baseUrl?: string;
  providerApiKey?: string;
  sorftimeMcpKey?: string;
}

export interface RuntimeSourceInput {
  dbSettings: Partial<RuntimeConfig>;
  env: NodeJS.ProcessEnv;
}

export function resolveRuntimeConfigFromSources(input: RuntimeSourceInput): RuntimeConfig {
  const provider = input.dbSettings.provider || (input.env.AGENT_PROVIDER === "claude" ? "claude" : "codex");
  const model =
    input.dbSettings.model ||
    (provider === "claude" ? input.env.MODEL : input.env.CODEX_MODEL) ||
    "gpt-5.4";
  const baseUrl =
    input.dbSettings.baseUrl ||
    (provider === "claude" ? input.env.ANTHROPIC_BASE_URL : input.env.OPENAI_BASE_URL);
  const providerApiKey =
    input.dbSettings.providerApiKey ||
    (provider === "claude" ? input.env.ANTHROPIC_API_KEY : (input.env.OPENAI_API_KEY || input.env.CODEX_API_KEY));
  const sorftimeMcpKey = input.dbSettings.sorftimeMcpKey || input.env.SORFTIME_MCP_KEY;

  return { provider, model, baseUrl, providerApiKey, sorftimeMcpKey };
}

async function getSettingJson<T>(key: string): Promise<T | null> {
  const row = db.select().from(appSettings).where(eq(appSettings.key, key)).get();
  if (!row) return null;
  return JSON.parse(row.valueJson) as T;
}

function getSecretValue(key: string): string | undefined {
  const row = db.select().from(secretConfigs).where(eq(secretConfigs.key, key)).get();
  if (!row) return undefined;
  const encryptionKey = normalizeEncryptionKey(process.env.APP_ENCRYPTION_KEY || "");
  return decryptSecret(
    {
      encryptedValue: row.encryptedValue,
      iv: row.iv,
      authTag: row.authTag,
    },
    encryptionKey,
  );
}

export async function getRuntimeConfig(): Promise<RuntimeConfig> {
  const providerSettings = await getSettingJson<Partial<RuntimeConfig>>("provider");
  const sorftimeSettings = await getSettingJson<Partial<RuntimeConfig>>("sorftime");
  const dbSettings: Partial<RuntimeConfig> = {
    ...providerSettings,
    ...sorftimeSettings,
    providerApiKey: getSecretValue("provider_api_key"),
    sorftimeMcpKey: getSecretValue("sorftime_mcp_key"),
  };
  return resolveRuntimeConfigFromSources({ dbSettings, env: process.env });
}
```

- [ ] **Step 8: Add logger redaction**

Modify `server/logger.ts` to import and apply `redactSecretText` before writing messages:

```ts
import { redactSecretText } from "./security/crypto.js";

function stringifyPart(part: unknown): string {
  const raw = typeof part === "string" ? part : JSON.stringify(part);
  return redactSecretText(raw || "");
}
```

Use `stringifyPart` in the existing file logging implementation.

- [ ] **Step 9: Run tests**

Run:

```bash
npx tsx --test server/security/crypto.test.ts server/settings/runtime-config.test.ts
npm run typecheck
```

Expected: PASS.

- [ ] **Step 10: Commit**

```bash
git add server/security server/settings server/logger.ts
git commit -m "feat: add encrypted runtime settings"
```

---

## Task 4: Add Conversation Persistence Repositories

**Files:**
- Create: `server/db/repositories/conversations.ts`
- Create: `server/db/repositories/conversations.test.ts`

**Interfaces:**
- Produces `createConversation(input?: { title?: string }): ConversationDto`
- Produces `listConversations(options?: { includeArchived?: boolean }): ConversationDto[]`
- Produces `getConversation(id: string): ConversationDetailDto | null`
- Produces `renameConversation(id: string, title: string): ConversationDto`
- Produces `archiveConversation(id: string): void`
- Produces `deleteConversation(id: string): void`
- Produces `appendMessage(input: AppendMessageInput): MessageDto`

- [ ] **Step 1: Write repository tests**

Create `server/db/repositories/conversations.test.ts`:

```ts
import { strict as assert } from "node:assert";
import { test } from "node:test";
import {
  appendMessage,
  archiveConversation,
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
  renameConversation,
} from "./conversations.js";

test("conversation can be created, restored, renamed, archived, and deleted", () => {
  const created = createConversation({ title: "Helium tanks" });
  appendMessage({ conversationId: created.id, role: "user", content: "/product-research helium US" });
  appendMessage({ conversationId: created.id, role: "assistant", content: "已开始分析。" });

  const detail = getConversation(created.id);
  assert.equal(detail?.messages.length, 2);

  const renamed = renameConversation(created.id, "Helium tank research");
  assert.equal(renamed.title, "Helium tank research");

  archiveConversation(created.id);
  assert.equal(listConversations().some((item) => item.id === created.id), false);
  assert.equal(listConversations({ includeArchived: true }).some((item) => item.id === created.id), true);

  deleteConversation(created.id);
  assert.equal(getConversation(created.id), null);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run:

```bash
npx tsx --test server/db/repositories/conversations.test.ts
```

Expected: FAIL because repository does not exist.

- [ ] **Step 3: Implement repository**

Create `server/db/repositories/conversations.ts`:

```ts
import crypto from "node:crypto";
import { asc, desc, eq, ne } from "drizzle-orm";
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

const now = () => new Date();
const id = () => crypto.randomUUID();

function toConversationDto(row: typeof conversations.$inferSelect): ConversationDto {
  return {
    id: row.id,
    title: row.title,
    status: row.status,
    createdAt: row.createdAt.getTime(),
    updatedAt: row.updatedAt.getTime(),
  };
}

function toMessageDto(row: typeof messages.$inferSelect): MessageDto {
  return {
    id: row.id,
    conversationId: row.conversationId,
    role: row.role,
    content: row.content,
    metadata: JSON.parse(row.metadataJson || "{}"),
    createdAt: row.createdAt.getTime(),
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
```

- [ ] **Step 4: Run tests**

Run:

```bash
npm run db:migrate
npx tsx --test server/db/repositories/conversations.test.ts
npm run typecheck
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add server/db/repositories/conversations.ts server/db/repositories/conversations.test.ts
git commit -m "feat: persist conversations and messages"
```

---

## Task 5: Add Settings API For Provider And Sorftime MCP

**Files:**
- Create: `server/db/repositories/settings.ts`
- Create: `server/routes/settings.ts`
- Modify: `server/index.ts`
- Modify: `server/agents/provider.ts`
- Test: `server/settings/runtime-config.test.ts`

**Interfaces:**
- Produces `GET /api/settings`
- Produces `PUT /api/settings/provider`
- Produces `PUT /api/settings/sorftime`
- Produces `POST /api/settings/provider/test`
- Produces `POST /api/settings/sorftime/test`
- Produces `DELETE /api/settings/secrets/:key`

- [ ] **Step 1: Create settings repository**

Create `server/db/repositories/settings.ts`:

```ts
import { eq } from "drizzle-orm";
import { db } from "../client.js";
import { appSettings, secretConfigs } from "../schema.js";
import { credentialPreview, encryptSecret, normalizeEncryptionKey } from "../../security/crypto.js";

function encryptionKey() {
  return normalizeEncryptionKey(process.env.APP_ENCRYPTION_KEY || "");
}

export function getJsonSetting<T>(key: string, fallback: T): T {
  const row = db.select().from(appSettings).where(eq(appSettings.key, key)).get();
  return row ? JSON.parse(row.valueJson) as T : fallback;
}

export function setJsonSetting(key: string, value: unknown): void {
  db.insert(appSettings)
    .values({ key, valueJson: JSON.stringify(value), updatedAt: new Date() })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { valueJson: JSON.stringify(value), updatedAt: new Date() },
    })
    .run();
}

export function setSecret(key: string, value: string): void {
  const encrypted = encryptSecret(value, encryptionKey());
  db.insert(secretConfigs)
    .values({
      key,
      encryptedValue: encrypted.encryptedValue,
      iv: encrypted.iv,
      authTag: encrypted.authTag,
      preview: credentialPreview(value),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: secretConfigs.key,
      set: {
        encryptedValue: encrypted.encryptedValue,
        iv: encrypted.iv,
        authTag: encrypted.authTag,
        preview: credentialPreview(value),
        updatedAt: new Date(),
      },
    })
    .run();
}

export function getSecretPreview(key: string): { hasSecret: boolean; preview: string | null } {
  const row = db.select().from(secretConfigs).where(eq(secretConfigs.key, key)).get();
  return { hasSecret: !!row, preview: row?.preview || null };
}

export function deleteSecret(key: string): void {
  db.delete(secretConfigs).where(eq(secretConfigs.key, key)).run();
}
```

- [ ] **Step 2: Create settings routes**

Create `server/routes/settings.ts`:

```ts
import express from "express";
import { PROVIDER_DEFAULTS } from "../settings/defaults.js";
import { getRuntimeConfig } from "../settings/runtime-config.js";
import { deleteSecret, getJsonSetting, getSecretPreview, setJsonSetting, setSecret } from "../db/repositories/settings.js";

export const settingsRouter = express.Router();

settingsRouter.get("/", async (_req, res) => {
  const provider = getJsonSetting("provider", {});
  const sorftime = getJsonSetting("sorftime", {});
  res.json({
    defaults: { providers: PROVIDER_DEFAULTS },
    provider,
    sorftime,
    secrets: {
      providerApiKey: getSecretPreview("provider_api_key"),
      sorftimeMcpKey: getSecretPreview("sorftime_mcp_key"),
    },
  });
});

settingsRouter.put("/provider", (req, res) => {
  const { provider, model, baseUrl, apiKey, enabled } = req.body || {};
  setJsonSetting("provider", { provider, model, baseUrl, enabled: enabled !== false });
  if (apiKey) setSecret("provider_api_key", apiKey);
  res.json({ ok: true, secret: getSecretPreview("provider_api_key") });
});

settingsRouter.put("/sorftime", (req, res) => {
  const { mcpKey, mcpUrl, enabled } = req.body || {};
  setJsonSetting("sorftime", { mcpUrl, enabled: enabled !== false });
  if (mcpKey) setSecret("sorftime_mcp_key", mcpKey);
  res.json({ ok: true, secret: getSecretPreview("sorftime_mcp_key") });
});

settingsRouter.post("/provider/test", async (_req, res) => {
  const config = await getRuntimeConfig();
  res.json({
    ok: !!config.providerApiKey && !!config.model,
    provider: config.provider,
    model: config.model,
    baseUrl: config.baseUrl,
    message: config.providerApiKey ? "Provider configuration is present." : "Provider API key is missing.",
  });
});

settingsRouter.post("/sorftime/test", async (_req, res) => {
  const config = await getRuntimeConfig();
  res.json({
    ok: !!config.sorftimeMcpKey,
    message: config.sorftimeMcpKey ? "Sorftime MCP key is present." : "Sorftime MCP key is missing.",
  });
});

settingsRouter.delete("/secrets/:key", (req, res) => {
  if (!["provider_api_key", "sorftime_mcp_key"].includes(req.params.key)) {
    return res.status(400).json({ error: "Unsupported secret key" });
  }
  deleteSecret(req.params.key);
  res.json({ ok: true });
});
```

- [ ] **Step 3: Register route**

Modify `server/index.ts`:

```ts
import { settingsRouter } from "./routes/settings.js";
import { runMigrations } from "./db/migrate.js";

runMigrations();
app.use("/api/settings", settingsRouter);
```

- [ ] **Step 4: Update health provider status**

Modify `server/agents/provider.ts` so `getAgentRuntimeHealth()` reports `hasProviderKey` and `hasSorftimeMcpKey` from `getRuntimeConfig()` when available. Keep synchronous fallback if route health cannot await by adding `getAgentRuntimeHealthAsync()` and using it in `/api/health`.

- [ ] **Step 5: Verify**

Run:

```bash
APP_ENCRYPTION_KEY=0123456789abcdef0123456789abcdef npm run typecheck
APP_ENCRYPTION_KEY=0123456789abcdef0123456789abcdef npm run build
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add server/db/repositories/settings.ts server/routes/settings.ts server/index.ts server/agents/provider.ts
git commit -m "feat: add configurable provider settings"
```

---

## Task 6: Add AI SDK Chat Stream Adapter

**Files:**
- Create: `server/agent-ui/events.ts`
- Create: `server/agent-ui/codex-event-adapter.ts`
- Create: `server/agent-ui/codex-event-adapter.test.ts`
- Create: `server/agent-ui/chat-route.ts`
- Modify: `server/index.ts`
- Modify: `server/agents/codex-agent.ts`
- Modify: `server/agents/types.ts`

**Interfaces:**
- Produces `POST /api/chat`
- Produces `toToolKind(name: string): ToolEventKind`
- Produces `summarizeToolEvent(name: string, input: unknown): string`
- Produces UI message data parts: `tool-event`, `run-status`, `artifact-created`

- [ ] **Step 1: Define UI event types**

Create `server/agent-ui/events.ts`:

```ts
export type ToolEventKind = "bash" | "mcp" | "web" | "file" | "system" | "artifact";

export interface ToolEventData {
  id: string;
  runId: string;
  kind: ToolEventKind;
  name: string;
  status: "running" | "done" | "failed";
  summary: string;
  inputPreview?: unknown;
  outputPreview?: string;
  startedAt: number;
  finishedAt?: number;
}

export interface RunStatusData {
  runId: string;
  status: "running" | "completed" | "failed" | "cancelled";
  provider: string;
  model: string;
  durationMs?: number;
  error?: string;
}

export interface ArtifactCreatedData {
  artifactId: string;
  title: string;
  path: string;
  type: string;
}
```

- [ ] **Step 2: Write adapter tests**

Create `server/agent-ui/codex-event-adapter.test.ts`:

```ts
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { summarizeToolEvent, toToolKind } from "./codex-event-adapter.js";

test("tool kind maps Bash and MCP names", () => {
  assert.equal(toToolKind("Bash"), "bash");
  assert.equal(toToolKind("sorftime.category_search_from_product_name"), "mcp");
  assert.equal(toToolKind("WebSearch"), "web");
});

test("tool summaries hide raw JSON by default", () => {
  assert.equal(
    summarizeToolEvent("sorftime.category_search_from_product_name", { productName: "helium tank", amzSite: "US" }),
    "调用 Sorftime：category_search_from_product_name",
  );
  assert.equal(
    summarizeToolEvent("Bash", { command: "/usr/bin/zsh -lc 'ls -la category-reports'" }),
    "执行命令：ls -la category-reports",
  );
});
```

- [ ] **Step 3: Implement adapter helpers**

Create `server/agent-ui/codex-event-adapter.ts`:

```ts
import crypto from "node:crypto";
import type { AgentMessage } from "../agents/types.js";
import type { ToolEventData, ToolEventKind } from "./events.js";

export function toToolKind(name: string): ToolEventKind {
  if (name === "Bash") return "bash";
  if (name.includes(".")) return "mcp";
  if (name === "WebSearch") return "web";
  if (name === "FileChange") return "file";
  return "system";
}

export function summarizeToolEvent(name: string, input: unknown): string {
  if (name.includes(".")) {
    const [, tool] = name.split(".", 2);
    return `调用 Sorftime：${tool || name}`;
  }
  if (name === "Bash") {
    const command = typeof input === "object" && input && "command" in input
      ? String((input as { command: unknown }).command)
      : "";
    const cleaned = command.replace(/^\/usr\/bin\/zsh -lc\s+/, "").replace(/^['"]|['"]$/g, "");
    return `执行命令：${cleaned.slice(0, 80)}`;
  }
  if (name === "WebSearch") return "执行网页搜索";
  if (name === "FileChange") return "写入或修改文件";
  return name;
}

export function agentToolMessageToData(runId: string, message: AgentMessage): ToolEventData | null {
  if (message.type !== "tool_use" || !message.toolName) return null;
  return {
    id: crypto.randomUUID(),
    runId,
    kind: toToolKind(message.toolName),
    name: message.toolName,
    status: "running",
    summary: summarizeToolEvent(message.toolName, message.toolInput),
    inputPreview: message.toolInput,
    startedAt: Date.now(),
  };
}
```

- [ ] **Step 4: Run adapter tests**

Run:

```bash
npx tsx --test server/agent-ui/codex-event-adapter.test.ts
```

Expected: PASS.

- [ ] **Step 5: Add chat route**

Create `server/agent-ui/chat-route.ts`:

```ts
import crypto from "node:crypto";
import express from "express";
import { createUIMessageStream, createUIMessageStreamResponse } from "ai";
import { AgentSession } from "../agent-client.js";
import { appendMessage, createConversation, getConversation } from "../db/repositories/conversations.js";
import { getRuntimeConfig } from "../settings/runtime-config.js";
import { agentToolMessageToData } from "./codex-event-adapter.js";

export const chatRouter = express.Router();

chatRouter.post("/", async (req, res) => {
  const { conversationId, message } = req.body || {};
  const conversation = conversationId && getConversation(conversationId)
    ? getConversation(conversationId)!
    : createConversation({ title: String(message || "新会话").slice(0, 60) });

  const content = String(message || "");
  appendMessage({ conversationId: conversation.id, role: "user", content });

  const runtimeConfig = await getRuntimeConfig();
  const runId = crypto.randomUUID();
  const agent = new AgentSession(runtimeConfig);
  agent.sendMessage(content);

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      writer.write({
        type: "data-run-status",
        data: {
          runId,
          status: "running",
          provider: runtimeConfig.provider,
          model: runtimeConfig.model,
        },
        transient: true,
      });

      let assistantText = "";
      for await (const event of agent.getOutputStream()) {
        if (event.type === "assistant" && event.content) {
          assistantText += event.content;
          writer.write({ type: "text-delta", textDelta: event.content });
        }

        const toolData = agentToolMessageToData(runId, event);
        if (toolData) {
          writer.write({ type: "data-tool-event", data: toolData, transient: true });
        }

        if (event.type === "error") {
          writer.write({
            type: "data-run-status",
            data: { runId, status: "failed", provider: runtimeConfig.provider, model: runtimeConfig.model, error: event.error },
            transient: true,
          });
        }
      }

      if (assistantText) {
        appendMessage({ conversationId: conversation.id, role: "assistant", content: assistantText, metadata: { runId } });
      }

      writer.write({
        type: "data-run-status",
        data: { runId, status: "completed", provider: runtimeConfig.provider, model: runtimeConfig.model },
        transient: true,
      });
    },
  });

  return createUIMessageStreamResponse({ stream }).pipe(res);
});
```

If Express cannot directly pipe the Web `Response` object returned by `createUIMessageStreamResponse`, replace the final line with a small adapter that copies headers and pipes `response.body` through `Readable.fromWeb`. The endpoint contract remains `POST /api/chat`.

- [ ] **Step 6: Register route**

Modify `server/index.ts`:

```ts
import { chatRouter } from "./agent-ui/chat-route.js";

app.use("/api/chat", chatRouter);
```

- [ ] **Step 7: Update AgentSession constructor**

Modify `server/agent-client.ts` and `server/agents/codex-agent.ts` so `new AgentSession(runtimeConfig)` passes provider, model, base URL, API key, and Sorftime MCP key to the concrete agent session.

The `CodexAgentSession` constructor should use passed config before environment variables:

```ts
this.codex = new Codex({
  apiKey: runtimeConfig.providerApiKey || process.env.OPENAI_API_KEY || process.env.CODEX_API_KEY,
  baseUrl: runtimeConfig.baseUrl || process.env.OPENAI_BASE_URL,
  config: { sandbox_workspace_write: { network_access: true } },
});
```

- [ ] **Step 8: Verify**

Run:

```bash
APP_ENCRYPTION_KEY=0123456789abcdef0123456789abcdef npm run typecheck
APP_ENCRYPTION_KEY=0123456789abcdef0123456789abcdef npm run build
```

Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add server/agent-ui server/index.ts server/agent-client.ts server/agents
git commit -m "feat: stream chat through AI SDK messages"
```

---

## Task 7: Build New Workbench Shell

**Files:**
- Create: `src/app/AppShell.tsx`
- Create: `src/app/routes.tsx`
- Create: `src/features/layout/ResizableWorkbench.tsx`
- Create: `src/styles/theme.css`
- Modify: `src/App.tsx`
- Modify: `src/main.tsx`
- Modify: `src/index.css`

**Interfaces:**
- Produces `AppShell`
- Produces `ResizableWorkbench`
- Keeps legacy chat hidden behind `?legacy=1` until replacement is complete

- [ ] **Step 1: Create design tokens**

Create `src/styles/theme.css`:

```css
:root {
  --amz-bg: #f6f4ef;
  --amz-panel: #fffdf8;
  --amz-panel-strong: #ffffff;
  --amz-border: #ded8cc;
  --amz-text: #23201b;
  --amz-muted: #746d62;
  --amz-subtle: #9a9285;
  --amz-accent: #256f68;
  --amz-accent-strong: #124f4a;
  --amz-warn: #b95c19;
  --amz-danger: #b42318;
  --amz-radius: 8px;
  --amz-shadow: 0 1px 2px rgba(35, 32, 27, 0.08), 0 8px 24px rgba(35, 32, 27, 0.06);
}

body {
  background: var(--amz-bg);
  color: var(--amz-text);
}
```

- [ ] **Step 2: Create resizable workbench**

Create `src/features/layout/ResizableWorkbench.tsx`:

```tsx
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import type { ReactNode } from "react";

export function ResizableWorkbench({
  sidebar,
  main,
  inspector,
}: {
  sidebar: ReactNode;
  main: ReactNode;
  inspector: ReactNode;
}) {
  return (
    <PanelGroup direction="horizontal" className="h-screen bg-[var(--amz-bg)] text-[var(--amz-text)]">
      <Panel defaultSize={20} minSize={16} maxSize={30} className="min-w-[240px] border-r border-[var(--amz-border)] bg-[var(--amz-panel)]">
        {sidebar}
      </Panel>
      <PanelResizeHandle className="w-1 bg-transparent hover:bg-[var(--amz-border)]" />
      <Panel defaultSize={52} minSize={36} className="min-w-0">
        {main}
      </Panel>
      <PanelResizeHandle className="w-1 bg-transparent hover:bg-[var(--amz-border)]" />
      <Panel defaultSize={28} minSize={20} maxSize={42} className="min-w-[320px] border-l border-[var(--amz-border)] bg-[var(--amz-panel)]">
        {inspector}
      </Panel>
    </PanelGroup>
  );
}
```

- [ ] **Step 3: Create AppShell skeleton**

Create `src/app/AppShell.tsx`:

```tsx
import { ResizableWorkbench } from "../features/layout/ResizableWorkbench";

export function AppShell() {
  return (
    <ResizableWorkbench
      sidebar={
        <aside className="flex h-full flex-col">
          <div className="border-b border-[var(--amz-border)] px-4 py-3">
            <div className="text-sm font-semibold">AmazonChat</div>
            <div className="text-xs text-[var(--amz-muted)]">卖家研究工作台</div>
          </div>
          <div className="flex-1 px-3 py-3 text-sm text-[var(--amz-muted)]">会话和报告导航将在这里显示</div>
        </aside>
      }
      main={
        <main className="flex h-full flex-col">
          <header className="border-b border-[var(--amz-border)] bg-[var(--amz-panel-strong)] px-5 py-3">
            <div className="text-sm font-medium">研究会话</div>
          </header>
          <div className="flex-1 px-6 py-5 text-sm text-[var(--amz-muted)]">聊天工作区将在这里显示</div>
        </main>
      }
      inspector={
        <aside className="flex h-full flex-col">
          <div className="border-b border-[var(--amz-border)] px-4 py-3 text-sm font-medium">运行与证据</div>
          <div className="flex-1 px-4 py-3 text-sm text-[var(--amz-muted)]">工具时间线、artifact 和证据将在这里显示</div>
        </aside>
      }
    />
  );
}
```

- [ ] **Step 4: Route App to shell**

Modify `src/App.tsx`:

```tsx
import { AppShell } from "./app/AppShell";

export default function App() {
  return <AppShell />;
}
```

Move the current `src/App.tsx` implementation to `src/app/LegacyApp.tsx` before this replacement if the legacy UI must remain accessible behind `?legacy=1`.

- [ ] **Step 5: Import theme**

Modify `src/main.tsx`:

```tsx
import "./styles/theme.css";
```

- [ ] **Step 6: Verify**

Run:

```bash
npm run typecheck
npm run build
```

Expected: PASS and the app loads a three-panel workbench.

- [ ] **Step 7: Commit**

```bash
git add src/app src/features/layout src/styles src/App.tsx src/main.tsx src/index.css
git commit -m "feat: add modern workbench shell"
```

---

## Task 8: Add assistant-ui Chat Workspace

**Files:**
- Create: `src/api/chatTransport.ts`
- Create: `src/features/chat/ChatWorkspace.tsx`
- Create: `src/features/chat/ToolTimeline.tsx`
- Create: `src/features/chat/toolRenderers.tsx`
- Create: `src/lib/formatToolEvent.ts`
- Create: `src/lib/formatToolEvent.test.ts`
- Modify: `src/app/AppShell.tsx`
- Modify: `src/types.ts`

**Interfaces:**
- Produces `ChatWorkspace({ conversationId }: { conversationId: string })`
- Produces `ToolTimeline({ events }: { events: ToolEventView[] })`
- Produces `formatToolEvent(event): string`
- Consumes `/api/chat`

- [ ] **Step 1: Write tool formatting test**

Create `src/lib/formatToolEvent.test.ts`:

```ts
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { formatToolEvent } from "./formatToolEvent";

test("formats MCP tool event without raw JSON", () => {
  assert.equal(
    formatToolEvent({ kind: "mcp", name: "sorftime.category_report", status: "running" }),
    "调用 Sorftime：category_report",
  );
});

test("formats bash event as action", () => {
  assert.equal(
    formatToolEvent({ kind: "bash", name: "Bash", status: "done", summary: "执行命令：ls -la reports" }),
    "执行命令：ls -la reports",
  );
});
```

- [ ] **Step 2: Implement tool formatter**

Create `src/lib/formatToolEvent.ts`:

```ts
export interface ToolEventView {
  kind: "bash" | "mcp" | "web" | "file" | "system" | "artifact";
  name: string;
  status: "running" | "done" | "failed";
  summary?: string;
}

export function formatToolEvent(event: ToolEventView): string {
  if (event.summary) return event.summary;
  if (event.kind === "mcp") return `调用 Sorftime：${event.name.split(".").pop()}`;
  if (event.kind === "bash") return "执行命令";
  if (event.kind === "web") return "执行网页搜索";
  if (event.kind === "file") return "修改文件";
  if (event.kind === "artifact") return "生成报告产物";
  return event.name;
}
```

- [ ] **Step 3: Create chat transport**

Create `src/api/chatTransport.ts`:

```ts
export async function postChatMessage(input: { conversationId: string; message: string }) {
  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(`Chat request failed: HTTP ${response.status}`);
  return response;
}
```

- [ ] **Step 4: Create timeline component**

Create `src/features/chat/ToolTimeline.tsx`:

```tsx
import { formatToolEvent, type ToolEventView } from "../../lib/formatToolEvent";

export function ToolTimeline({ events }: { events: ToolEventView[] }) {
  return (
    <div className="space-y-2">
      {events.length === 0 ? (
        <div className="text-sm text-[var(--amz-muted)]">运行事件会显示在这里。</div>
      ) : (
        events.map((event, index) => (
          <div key={`${event.name}-${index}`} className="rounded-md border border-[var(--amz-border)] bg-white px-3 py-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm">{formatToolEvent(event)}</span>
              <span className="text-xs text-[var(--amz-muted)]">{event.status}</span>
            </div>
          </div>
        ))
      )}
    </div>
  );
}
```

- [ ] **Step 5: Create ChatWorkspace**

Create `src/features/chat/ChatWorkspace.tsx`:

```tsx
import { useState } from "react";
import { useChat } from "@ai-sdk/react";
import { AssistantRuntimeProvider } from "@assistant-ui/react";
import { useAISDKRuntime } from "@assistant-ui/react-ai-sdk";

export function ChatWorkspace({ conversationId }: { conversationId: string }) {
  const [input, setInput] = useState("");
  const chat = useChat({
    id: conversationId,
    api: "/api/chat",
    body: { conversationId },
  });
  const runtime = useAISDKRuntime(chat);

  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <section className="flex h-full flex-col bg-[var(--amz-bg)]">
        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div className="mx-auto max-w-3xl space-y-4">
            {chat.messages.length === 0 ? (
              <div className="rounded-md border border-[var(--amz-border)] bg-[var(--amz-panel)] p-5">
                <h2 className="text-base font-semibold">开始一次 Amazon 调研</h2>
                <p className="mt-1 text-sm text-[var(--amz-muted)]">输入 ASIN、关键词或命令，报告和证据会自动进入右侧工作区。</p>
              </div>
            ) : (
              chat.messages.map((message) => (
                <div key={message.id} className={message.role === "user" ? "text-right" : "text-left"}>
                  <div className="inline-block max-w-[86%] rounded-lg border border-[var(--amz-border)] bg-white px-4 py-3 text-sm shadow-sm">
                    {message.parts?.map((part, index) => part.type === "text" ? <span key={index}>{part.text}</span> : null)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
        <form
          className="border-t border-[var(--amz-border)] bg-[var(--amz-panel)] px-5 py-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!input.trim()) return;
            chat.sendMessage({ text: input });
            setInput("");
          }}
        >
          <div className="mx-auto flex max-w-3xl gap-2">
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              className="min-h-[44px] flex-1 resize-none rounded-md border border-[var(--amz-border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--amz-accent)]"
              placeholder="/product-research &quot;helium tank for balloons&quot; US"
            />
            <button className="rounded-md bg-[var(--amz-accent)] px-4 py-2 text-sm font-medium text-white hover:bg-[var(--amz-accent-strong)]">
              发送
            </button>
          </div>
        </form>
      </section>
    </AssistantRuntimeProvider>
  );
}
```

- [ ] **Step 6: Wire workspace into shell**

Modify `src/app/AppShell.tsx` to render `<ChatWorkspace conversationId={selectedConversationId} />` in the main panel and `<ToolTimeline events={[]} />` in the inspector panel.

- [ ] **Step 7: Verify**

Run:

```bash
npx tsx --test src/lib/formatToolEvent.test.ts
npm run typecheck
npm run build
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/api src/features/chat src/lib/formatToolEvent* src/app/AppShell.tsx src/types.ts
git commit -m "feat: add assistant chat workspace"
```

---

## Task 9: Add Conversation Sidebar And Deletion UX

**Files:**
- Create: `src/api/conversations.ts`
- Create: `src/features/conversations/ConversationSidebar.tsx`
- Create: `src/features/conversations/conversationActions.test.ts`
- Modify: `server/routes/conversations.ts`
- Modify: `server/index.ts`
- Modify: `src/app/AppShell.tsx`

**Interfaces:**
- Backend endpoints:
  - `GET /api/conversations`
  - `POST /api/conversations`
  - `GET /api/conversations/:id`
  - `PATCH /api/conversations/:id`
  - `POST /api/conversations/:id/archive`
  - `DELETE /api/conversations/:id?deleteArtifacts=true|false`
- Frontend functions:
  - `listConversations()`
  - `createConversation()`
  - `renameConversation(id, title)`
  - `archiveConversation(id)`
  - `deleteConversation(id, options)`

- [ ] **Step 1: Create backend conversation routes**

Create `server/routes/conversations.ts`:

```ts
import express from "express";
import {
  archiveConversation,
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
  renameConversation,
} from "../db/repositories/conversations.js";

export const conversationsRouter = express.Router();

conversationsRouter.get("/", (req, res) => {
  res.json(listConversations({ includeArchived: req.query.includeArchived === "true" }));
});

conversationsRouter.post("/", (req, res) => {
  res.status(201).json(createConversation({ title: req.body?.title }));
});

conversationsRouter.get("/:id", (req, res) => {
  const conversation = getConversation(req.params.id);
  if (!conversation) return res.status(404).json({ error: "Conversation not found" });
  res.json(conversation);
});

conversationsRouter.patch("/:id", (req, res) => {
  res.json(renameConversation(req.params.id, String(req.body?.title || "未命名会话")));
});

conversationsRouter.post("/:id/archive", (req, res) => {
  archiveConversation(req.params.id);
  res.json({ ok: true });
});

conversationsRouter.delete("/:id", (req, res) => {
  deleteConversation(req.params.id);
  res.json({ ok: true, deleteArtifacts: req.query.deleteArtifacts === "true" });
});
```

- [ ] **Step 2: Register route**

Modify `server/index.ts`:

```ts
import { conversationsRouter } from "./routes/conversations.js";

app.use("/api/conversations", conversationsRouter);
```

- [ ] **Step 3: Create frontend API client**

Create `src/api/conversations.ts`:

```ts
export interface ConversationListItem {
  id: string;
  title: string;
  status: "active" | "archived" | "deleted";
  updatedAt: number;
}

export async function listConversations(): Promise<ConversationListItem[]> {
  const res = await fetch("/api/conversations");
  if (!res.ok) throw new Error("Failed to list conversations");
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

export async function deleteConversation(id: string, deleteArtifacts: boolean): Promise<void> {
  const res = await fetch(`/api/conversations/${id}?deleteArtifacts=${deleteArtifacts ? "true" : "false"}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete conversation");
}
```

- [ ] **Step 4: Add conversation actions test**

Create `src/features/conversations/conversationActions.test.ts`:

```ts
import { strict as assert } from "node:assert";
import { test } from "node:test";

function deleteLabel(deleteArtifacts: boolean) {
  return deleteArtifacts ? "删除会话和报告文件" : "仅删除会话记录";
}

test("delete labels distinguish artifact deletion", () => {
  assert.equal(deleteLabel(false), "仅删除会话记录");
  assert.equal(deleteLabel(true), "删除会话和报告文件");
});
```

- [ ] **Step 5: Create sidebar**

Create `src/features/conversations/ConversationSidebar.tsx`:

```tsx
import { useEffect, useState } from "react";
import { createConversation, deleteConversation, listConversations, type ConversationListItem } from "../../api/conversations";

export function ConversationSidebar({
  selectedId,
  onSelect,
}: {
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const [items, setItems] = useState<ConversationListItem[]>([]);

  async function refresh() {
    setItems(await listConversations());
  }

  useEffect(() => {
    refresh().catch(console.error);
  }, []);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-[var(--amz-border)] px-4 py-3">
        <div className="text-sm font-semibold">AmazonChat</div>
        <button
          className="mt-3 w-full rounded-md border border-[var(--amz-border)] bg-white px-3 py-2 text-sm hover:border-[var(--amz-accent)]"
          onClick={async () => {
            const created = await createConversation();
            await refresh();
            onSelect(created.id);
          }}
        >
          新建会话
        </button>
      </div>
      <div className="flex-1 overflow-y-auto p-2">
        {items.map((item) => (
          <div key={item.id} className={`group rounded-md ${selectedId === item.id ? "bg-white shadow-sm" : "hover:bg-white/70"}`}>
            <button className="w-full truncate px-3 py-2 text-left text-sm" onClick={() => onSelect(item.id)}>
              {item.title}
            </button>
            <button
              className="mx-3 mb-2 hidden rounded border border-[var(--amz-border)] px-2 py-1 text-xs text-[var(--amz-danger)] group-hover:block"
              onClick={async () => {
                const deleteFiles = window.confirm("是否同时删除这个会话关联的报告文件？点击“确定”会删除报告文件，点击“取消”仅删除会话。");
                await deleteConversation(item.id, deleteFiles);
                await refresh();
              }}
            >
              删除
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 6: Wire into shell**

Modify `src/app/AppShell.tsx` to maintain `selectedConversationId` and render `ConversationSidebar`.

- [ ] **Step 7: Verify**

Run:

```bash
npx tsx --test src/features/conversations/conversationActions.test.ts
npm run typecheck
npm run build
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add server/routes/conversations.ts server/index.ts src/api/conversations.ts src/features/conversations src/app/AppShell.tsx
git commit -m "feat: add removable conversation history"
```

---

## Task 10: Add System Settings Frontend

**Files:**
- Create: `src/api/settings.ts`
- Create: `src/features/settings/SettingsPage.tsx`
- Modify: `src/app/AppShell.tsx`

**Interfaces:**
- Produces settings page where users can save provider and Sorftime MCP config.
- Consumes `/api/settings` endpoints.
- Displays masked secret previews only.

- [ ] **Step 1: Create settings API client**

Create `src/api/settings.ts`:

```ts
export interface SettingsPayload {
  provider: { provider?: string; model?: string; baseUrl?: string; enabled?: boolean };
  sorftime: { mcpUrl?: string; enabled?: boolean };
  secrets: {
    providerApiKey: { hasSecret: boolean; preview: string | null };
    sorftimeMcpKey: { hasSecret: boolean; preview: string | null };
  };
}

export async function getSettings(): Promise<SettingsPayload> {
  const res = await fetch("/api/settings");
  if (!res.ok) throw new Error("Failed to load settings");
  return res.json();
}

export async function saveProviderSettings(input: { provider: string; model: string; baseUrl?: string; apiKey?: string }) {
  const res = await fetch("/api/settings/provider", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...input, enabled: true }),
  });
  if (!res.ok) throw new Error("Failed to save provider settings");
  return res.json();
}

export async function saveSorftimeSettings(input: { mcpKey?: string; mcpUrl?: string }) {
  const res = await fetch("/api/settings/sorftime", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...input, enabled: true }),
  });
  if (!res.ok) throw new Error("Failed to save Sorftime settings");
  return res.json();
}
```

- [ ] **Step 2: Create SettingsPage**

Create `src/features/settings/SettingsPage.tsx`:

```tsx
import { useEffect, useState } from "react";
import { getSettings, saveProviderSettings, saveSorftimeSettings, type SettingsPayload } from "../../api/settings";

export function SettingsPage() {
  const [settings, setSettings] = useState<SettingsPayload | null>(null);
  const [providerKey, setProviderKey] = useState("");
  const [sorftimeKey, setSorftimeKey] = useState("");
  const [model, setModel] = useState("gpt-5.4");
  const [baseUrl, setBaseUrl] = useState("https://api.openai.com/v1");

  async function refresh() {
    const next = await getSettings();
    setSettings(next);
    setModel(next.provider.model || "gpt-5.4");
    setBaseUrl(next.provider.baseUrl || "https://api.openai.com/v1");
  }

  useEffect(() => {
    refresh().catch(console.error);
  }, []);

  return (
    <div className="h-full overflow-y-auto bg-[var(--amz-bg)] px-8 py-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <header>
          <h1 className="text-xl font-semibold">系统配置</h1>
          <p className="mt-1 text-sm text-[var(--amz-muted)]">密钥会加密保存在后端数据库，前端只显示脱敏预览。</p>
        </header>

        <section className="rounded-lg border border-[var(--amz-border)] bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold">AI Provider</h2>
          <div className="mt-4 grid gap-3">
            <label className="text-sm">模型</label>
            <input value={model} onChange={(e) => setModel(e.target.value)} className="rounded-md border border-[var(--amz-border)] px-3 py-2 text-sm" />
            <label className="text-sm">Base URL</label>
            <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} className="rounded-md border border-[var(--amz-border)] px-3 py-2 text-sm" />
            <label className="text-sm">API Key {settings?.secrets.providerApiKey.hasSecret ? `(${settings.secrets.providerApiKey.preview})` : ""}</label>
            <input value={providerKey} onChange={(e) => setProviderKey(e.target.value)} type="password" className="rounded-md border border-[var(--amz-border)] px-3 py-2 text-sm" />
            <button
              className="w-fit rounded-md bg-[var(--amz-accent)] px-4 py-2 text-sm font-medium text-white"
              onClick={async () => {
                await saveProviderSettings({ provider: "codex", model, baseUrl, apiKey: providerKey || undefined });
                setProviderKey("");
                await refresh();
              }}
            >
              保存 AI 配置
            </button>
          </div>
        </section>

        <section className="rounded-lg border border-[var(--amz-border)] bg-white p-5 shadow-sm">
          <h2 className="text-base font-semibold">Sorftime MCP</h2>
          <div className="mt-4 grid gap-3">
            <label className="text-sm">MCP Key {settings?.secrets.sorftimeMcpKey.hasSecret ? `(${settings.secrets.sorftimeMcpKey.preview})` : ""}</label>
            <input value={sorftimeKey} onChange={(e) => setSorftimeKey(e.target.value)} type="password" className="rounded-md border border-[var(--amz-border)] px-3 py-2 text-sm" />
            <button
              className="w-fit rounded-md bg-[var(--amz-accent)] px-4 py-2 text-sm font-medium text-white"
              onClick={async () => {
                await saveSorftimeSettings({ mcpKey: sorftimeKey || undefined });
                setSorftimeKey("");
                await refresh();
              }}
            >
              保存 Sorftime 配置
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
```

- [ ] **Step 3: Add settings navigation**

Modify `src/app/AppShell.tsx` to add a Settings button in the sidebar and switch main content to `<SettingsPage />` when selected.

- [ ] **Step 4: Verify**

Run:

```bash
npm run typecheck
npm run build
```

Expected: PASS. Saving settings should not expose full secret in network responses after save.

- [ ] **Step 5: Commit**

```bash
git add src/api/settings.ts src/features/settings src/app/AppShell.tsx
git commit -m "feat: add encrypted system settings UI"
```

---

## Task 11: Add Report Artifact Ingestion And Workspace API

**Files:**
- Create: `server/reports/scan.ts`
- Create: `server/reports/ingest.ts`
- Create: `server/reports/ingest.test.ts`
- Create: `server/db/repositories/artifacts.ts`
- Create: `server/routes/reports.ts`
- Modify: `server/index.ts`

**Interfaces:**
- Produces `scanReportDirectories(): ReportCandidate[]`
- Produces `ingestReports(): ArtifactDto[]`
- Produces `GET /api/artifacts`
- Produces `GET /api/artifacts/:id`
- Produces `GET /api/artifacts/:id/files`

- [ ] **Step 1: Create artifact repository**

Create `server/db/repositories/artifacts.ts`:

```ts
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "../client.js";
import { artifactFiles, artifacts, evidenceLinks } from "../schema.js";

export interface ArtifactInput {
  type: "report" | "dashboard" | "data" | "source" | "csv" | "log" | "other";
  reportKind?: string;
  title: string;
  rootDir: string;
  mainPath: string;
  metadata?: Record<string, unknown>;
}

export function upsertArtifact(input: ArtifactInput) {
  const existing = db.select().from(artifacts).where(eq(artifacts.mainPath, input.mainPath)).get();
  const id = existing?.id || crypto.randomUUID();
  db.insert(artifacts)
    .values({
      id,
      type: input.type,
      reportKind: input.reportKind,
      title: input.title,
      rootDir: input.rootDir,
      mainPath: input.mainPath,
      metadataJson: JSON.stringify(input.metadata || {}),
      createdAt: existing?.createdAt || new Date(),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: artifacts.mainPath,
      set: {
        title: input.title,
        metadataJson: JSON.stringify(input.metadata || {}),
        updatedAt: new Date(),
      },
    })
    .run();
  return db.select().from(artifacts).where(eq(artifacts.id, id)).get()!;
}

export function listArtifacts() {
  return db.select().from(artifacts).all();
}

export function getArtifact(id: string) {
  return db.select().from(artifacts).where(eq(artifacts.id, id)).get();
}

export function listArtifactFiles(id: string) {
  return db.select().from(artifactFiles).where(eq(artifactFiles.artifactId, id)).all();
}

export function listEvidenceLinks(id: string) {
  return db.select().from(evidenceLinks).where(eq(evidenceLinks.artifactId, id)).all();
}
```

- [ ] **Step 2: Create scanner**

Create `server/reports/scan.ts`:

```ts
import fs from "node:fs";
import path from "node:path";

const REPORT_ROOTS = [
  { kind: "general", dir: "reports" },
  { kind: "review-analysis", dir: "review-analysis-reports" },
  { kind: "category-selection", dir: "category-reports" },
  { kind: "keyword-research", dir: "keyword-reports" },
  { kind: "product-research", dir: "product-research-reports" },
];

export interface ReportCandidate {
  reportKind: string;
  rootDir: string;
  title: string;
  mainPath: string;
}

export function scanReportDirectories(cwd = process.cwd()): ReportCandidate[] {
  const candidates: ReportCandidate[] = [];
  for (const root of REPORT_ROOTS) {
    const abs = path.resolve(cwd, root.dir);
    if (!fs.existsSync(abs)) continue;
    for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
      if (entry.name === "archive") continue;
      const full = path.join(abs, entry.name);
      const reportPath = entry.isDirectory() ? path.join(full, "report.md") : full;
      if (!fs.existsSync(reportPath)) continue;
      candidates.push({
        reportKind: root.kind,
        rootDir: path.relative(cwd, entry.isDirectory() ? full : abs).replace(/\\/g, "/"),
        title: entry.isDirectory() ? entry.name : path.basename(entry.name, path.extname(entry.name)),
        mainPath: path.relative(cwd, reportPath).replace(/\\/g, "/"),
      });
    }
  }
  return candidates;
}
```

- [ ] **Step 3: Create ingestion**

Create `server/reports/ingest.ts`:

```ts
import { scanReportDirectories } from "./scan.js";
import { upsertArtifact } from "../db/repositories/artifacts.js";

export function ingestReports() {
  return scanReportDirectories().map((candidate) =>
    upsertArtifact({
      type: "report",
      reportKind: candidate.reportKind,
      title: candidate.title,
      rootDir: candidate.rootDir,
      mainPath: candidate.mainPath,
      metadata: { reportKind: candidate.reportKind },
    }),
  );
}
```

- [ ] **Step 4: Create ingestion test**

Create `server/reports/ingest.test.ts`:

```ts
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { scanReportDirectories } from "./scan.js";

test("scanReportDirectories ignores archive and finds report.md", () => {
  const candidates = scanReportDirectories(process.cwd());
  assert.equal(candidates.every((item) => !item.mainPath.includes("/archive/")), true);
});
```

- [ ] **Step 5: Create routes**

Create `server/routes/reports.ts`:

```ts
import express from "express";
import { getArtifact, listArtifactFiles, listArtifacts, listEvidenceLinks } from "../db/repositories/artifacts.js";
import { ingestReports } from "../reports/ingest.js";

export const reportsRouter = express.Router();

reportsRouter.get("/", (_req, res) => {
  ingestReports();
  res.json(listArtifacts());
});

reportsRouter.get("/:id", (req, res) => {
  const artifact = getArtifact(req.params.id);
  if (!artifact) return res.status(404).json({ error: "Artifact not found" });
  res.json({ artifact, files: listArtifactFiles(req.params.id), evidence: listEvidenceLinks(req.params.id) });
});
```

- [ ] **Step 6: Register routes**

Modify `server/index.ts` to use new report API while keeping static report serving:

```ts
import { reportsRouter } from "./routes/reports.js";

app.use("/api/artifacts", reportsRouter);
```

- [ ] **Step 7: Verify**

Run:

```bash
npx tsx --test server/reports/ingest.test.ts
npm run typecheck
npm run build
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add server/reports server/routes/reports.ts server/db/repositories/artifacts.ts server/index.ts
git commit -m "feat: ingest reports as artifacts"
```

---

## Task 12: Build Report Workspace And Source Data Viewer

**Files:**
- Create: `src/api/reports.ts`
- Create: `src/features/reports/ReportWorkspace.tsx`
- Create: `src/features/reports/ReportList.tsx`
- Create: `src/features/reports/ReportReader.tsx`
- Create: `src/features/reports/SourceDataViewer.tsx`
- Modify: `src/app/AppShell.tsx`
- Modify: `src/reportPreview.ts`

**Interfaces:**
- Produces `ReportWorkspace`
- Supports Markdown, HTML, JSON, CSV, TXT/log file viewing.
- Uses artifact API instead of raw file tree as the primary report UX.

- [ ] **Step 1: Create reports API**

Create `src/api/reports.ts`:

```ts
export interface ArtifactDto {
  id: string;
  title: string;
  type: string;
  reportKind: string | null;
  mainPath: string;
  rootDir: string;
  createdAt: string;
  updatedAt: string;
}

export async function listArtifacts(): Promise<ArtifactDto[]> {
  const res = await fetch("/api/artifacts");
  if (!res.ok) throw new Error("Failed to load artifacts");
  return res.json();
}
```

- [ ] **Step 2: Create report list**

Create `src/features/reports/ReportList.tsx`:

```tsx
import type { ArtifactDto } from "../../api/reports";

export function ReportList({
  artifacts,
  selectedId,
  onSelect,
}: {
  artifacts: ArtifactDto[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="space-y-2">
      {artifacts.map((artifact) => (
        <button
          key={artifact.id}
          onClick={() => onSelect(artifact.id)}
          className={`w-full rounded-md border px-3 py-2 text-left text-sm ${
            selectedId === artifact.id ? "border-[var(--amz-accent)] bg-white" : "border-[var(--amz-border)] bg-white/70"
          }`}
        >
          <div className="font-medium">{artifact.title}</div>
          <div className="mt-1 text-xs text-[var(--amz-muted)]">{artifact.reportKind || artifact.type}</div>
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 3: Create report reader**

Create `src/features/reports/ReportReader.tsx`:

```tsx
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function ReportReader({ path }: { path: string | null }) {
  const [content, setContent] = useState("");

  useEffect(() => {
    if (!path) return;
    fetch(`/${path}`).then((res) => res.text()).then(setContent).catch((err) => setContent(`无法加载报告：${String(err)}`));
  }, [path]);

  if (!path) return <div className="text-sm text-[var(--amz-muted)]">选择一个报告查看。</div>;
  if (path.endsWith(".html")) return <iframe className="h-full w-full rounded-md border border-[var(--amz-border)] bg-white" src={`/${path}`} />;

  return (
    <article className="prose max-w-none rounded-md border border-[var(--amz-border)] bg-white p-6">
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
    </article>
  );
}
```

Add missing imports at the top:

```tsx
import { useEffect, useState } from "react";
```

- [ ] **Step 4: Create workspace**

Create `src/features/reports/ReportWorkspace.tsx`:

```tsx
import { useEffect, useState } from "react";
import { listArtifacts, type ArtifactDto } from "../../api/reports";
import { ReportList } from "./ReportList";
import { ReportReader } from "./ReportReader";

export function ReportWorkspace() {
  const [artifacts, setArtifacts] = useState<ArtifactDto[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = artifacts.find((item) => item.id === selectedId) || null;

  useEffect(() => {
    listArtifacts().then((items) => {
      setArtifacts(items);
      setSelectedId(items[0]?.id || null);
    }).catch(console.error);
  }, []);

  return (
    <div className="grid h-full grid-cols-[320px_1fr] gap-4 p-5">
      <aside className="overflow-y-auto">
        <ReportList artifacts={artifacts} selectedId={selectedId} onSelect={setSelectedId} />
      </aside>
      <main className="min-w-0 overflow-y-auto">
        <ReportReader path={selected?.mainPath || null} />
      </main>
    </div>
  );
}
```

- [ ] **Step 5: Wire into shell**

Modify `src/app/AppShell.tsx` to add a Reports navigation item and render `ReportWorkspace`.

- [ ] **Step 6: Verify**

Run:

```bash
npm run typecheck
npm run build
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/api/reports.ts src/features/reports src/app/AppShell.tsx src/reportPreview.ts
git commit -m "feat: add report artifact workspace"
```

---

## Task 13: Add Evidence Links And Provenance UI

**Files:**
- Create: `server/reports/evidence.ts`
- Create: `server/reports/evidence.test.ts`
- Create: `src/features/reports/provenance.ts`
- Create: `src/features/reports/provenance.test.ts`
- Create: `src/features/reports/EvidenceDrawer.tsx`
- Create: `src/lib/jsonPath.ts`
- Create: `src/lib/jsonPath.test.ts`
- Modify: `.agents/skills/product-research/SKILL.md`
- Modify: `.agents/skills/product-research/scripts/collect_data.py`
- Modify: `.agents/skills/product-research/scripts/run_analysis.py`

**Interfaces:**
- Produces evidence manifest file `evidence.json` in report output directories.
- Produces `parseEvidenceManifest(path): EvidenceLinkInput[]`
- Produces source badges: `数据源`, `脚本统计`, `AI 判断`
- Requires product-research reports to write AI judgments with evidence anchors.

- [ ] **Step 1: Create JSON path helper test**

Create `src/lib/jsonPath.test.ts`:

```ts
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { getByJsonPath } from "./jsonPath";

test("getByJsonPath resolves simple object and array paths", () => {
  const data = { market: { products: [{ asin: "B001" }] } };
  assert.equal(getByJsonPath(data, "$.market.products[0].asin"), "B001");
});
```

- [ ] **Step 2: Implement JSON path helper**

Create `src/lib/jsonPath.ts`:

```ts
export function getByJsonPath(data: unknown, path: string): unknown {
  if (!path.startsWith("$.")) return undefined;
  const tokens = path
    .slice(2)
    .replace(/\[(\d+)\]/g, ".$1")
    .split(".")
    .filter(Boolean);
  let current: unknown = data;
  for (const token of tokens) {
    if (current && typeof current === "object" && token in current) {
      current = (current as Record<string, unknown>)[token];
    } else {
      return undefined;
    }
  }
  return current;
}
```

- [ ] **Step 3: Create provenance helper test**

Create `src/features/reports/provenance.test.ts`:

```ts
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { provenanceLabel } from "./provenance";

test("provenance labels are explicit", () => {
  assert.equal(provenanceLabel("source_data"), "数据源");
  assert.equal(provenanceLabel("computed_metric"), "脚本统计");
  assert.equal(provenanceLabel("agent_judgment"), "AI 判断");
});
```

- [ ] **Step 4: Implement provenance helper**

Create `src/features/reports/provenance.ts`:

```ts
export type ClaimKind = "source_data" | "computed_metric" | "agent_judgment";

export function provenanceLabel(kind: ClaimKind): string {
  if (kind === "source_data") return "数据源";
  if (kind === "computed_metric") return "脚本统计";
  return "AI 判断";
}

export function provenanceClassName(kind: ClaimKind): string {
  if (kind === "source_data") return "bg-blue-50 text-blue-700 border-blue-200";
  if (kind === "computed_metric") return "bg-emerald-50 text-emerald-700 border-emerald-200";
  return "bg-amber-50 text-amber-800 border-amber-200";
}
```

- [ ] **Step 5: Create evidence manifest parser**

Create `server/reports/evidence.ts`:

```ts
import fs from "node:fs";

export interface EvidenceLinkInput {
  claimId: string;
  claimText: string;
  claimKind: "source_data" | "computed_metric" | "agent_judgment";
  sourceFilePath: string;
  jsonPath?: string;
  quote?: string;
}

export function parseEvidenceManifest(path: string): EvidenceLinkInput[] {
  if (!fs.existsSync(path)) return [];
  const payload = JSON.parse(fs.readFileSync(path, "utf8"));
  if (!Array.isArray(payload.claims)) return [];
  return payload.claims.map((item: any) => ({
    claimId: String(item.claim_id),
    claimText: String(item.claim_text),
    claimKind: item.claim_kind,
    sourceFilePath: String(item.source_file),
    jsonPath: item.json_path ? String(item.json_path) : undefined,
    quote: item.quote ? String(item.quote) : undefined,
  }));
}
```

- [ ] **Step 6: Add evidence manifest requirement to product-research skill**

Modify `.agents/skills/product-research/SKILL.md` so Stage 2 LLM outputs include:

```markdown
### Evidence Manifest Requirement

Every VOC summary, barrier assessment, and decision score must be represented in `evidence.json`.

Each claim must include:
- `claim_id`: stable id, such as `decision.overall_score`
- `claim_text`: human readable conclusion
- `claim_kind`: `source_data`, `computed_metric`, or `agent_judgment`
- `source_file`: relative source file path
- `json_path`: JSON path when applicable
- `quote`: short excerpt when the evidence is review text

AI judgments must not be described as Sorftime-provided fields.
```

- [ ] **Step 7: Update product-research data skeleton**

Modify `.agents/skills/product-research/scripts/collect_data.py` to add:

```python
"evidence": {
    "claims": []
}
```

to the initial `summary`.

- [ ] **Step 8: Update run analysis final validation**

Modify `.agents/skills/product-research/scripts/run_analysis.py` so `--final` checks for `evidence.json` or `data.json["evidence"]["claims"]` and warns when `decision`, `voc_analysis`, or `barriers` exist without evidence.

- [ ] **Step 9: Create EvidenceDrawer**

Create `src/features/reports/EvidenceDrawer.tsx`:

```tsx
import { provenanceClassName, provenanceLabel, type ClaimKind } from "./provenance";

export interface EvidenceItem {
  claimId: string;
  claimText: string;
  claimKind: ClaimKind;
  sourceFilePath: string;
  jsonPath?: string;
  quote?: string;
}

export function EvidenceDrawer({ item, onClose }: { item: EvidenceItem | null; onClose: () => void }) {
  if (!item) return null;
  return (
    <aside className="fixed right-0 top-0 z-30 h-screen w-[420px] border-l border-[var(--amz-border)] bg-white p-5 shadow-xl">
      <button className="mb-4 text-sm text-[var(--amz-muted)]" onClick={onClose}>关闭</button>
      <div className={`inline-flex rounded border px-2 py-1 text-xs ${provenanceClassName(item.claimKind)}`}>
        {provenanceLabel(item.claimKind)}
      </div>
      <h2 className="mt-3 text-base font-semibold">{item.claimText}</h2>
      <dl className="mt-4 space-y-3 text-sm">
        <div>
          <dt className="text-[var(--amz-muted)]">源文件</dt>
          <dd className="font-mono text-xs">{item.sourceFilePath}</dd>
        </div>
        {item.jsonPath && (
          <div>
            <dt className="text-[var(--amz-muted)]">JSON Path</dt>
            <dd className="font-mono text-xs">{item.jsonPath}</dd>
          </div>
        )}
        {item.quote && (
          <div>
            <dt className="text-[var(--amz-muted)]">引用</dt>
            <dd className="rounded-md bg-[var(--amz-bg)] p-3">{item.quote}</dd>
          </div>
        )}
      </dl>
    </aside>
  );
}
```

- [ ] **Step 10: Verify**

Run:

```bash
npx tsx --test src/lib/jsonPath.test.ts src/features/reports/provenance.test.ts
PYTHONPYCACHEPREFIX=/tmp/amazon-chat-pycache python3 -m py_compile .agents/skills/product-research/scripts/collect_data.py .agents/skills/product-research/scripts/run_analysis.py
npm run typecheck
npm run build
```

Expected: PASS.

- [ ] **Step 11: Commit**

```bash
git add server/reports/evidence.ts src/features/reports src/lib/jsonPath* .agents/skills/product-research
git commit -m "feat: add report evidence provenance"
```

---

## Task 14: Remove Legacy WebSocket Chat Path

**Files:**
- Delete: `src/hooks/useWebSocket.ts`
- Delete: `server/message-queue.ts` if unused
- Modify: `server/index.ts`
- Modify: `src/types.ts`
- Modify: `src/App.tsx`

**Interfaces:**
- Removes `/ws` and custom `WSMessage` path after `/api/chat` is verified.
- Keeps static report file serving.

- [ ] **Step 1: Search legacy references**

Run:

```bash
rg -n "useWebSocket|WSMessage|/ws|WebSocketServer|message-queue|ClientWS|sessions = new Map" src server -S
```

Expected: references are limited to files planned for deletion or cleanup.

- [ ] **Step 2: Remove `/ws` server code**

Modify `server/index.ts` to remove:

```ts
import { WebSocketServer, WebSocket } from "ws";
```

Remove `ClientWS`, in-memory `Session`, `sessions`, `getOrCreateSession`, `broadcast`, `formatMessage`, `startListening`, the `WebSocketServer` setup, heartbeat interval, and empty-session cleanup interval.

Keep:

```ts
const server = createServer(app);
server.listen(PORT, () => {
  fileLog("Server", `AmazonChat Server listening on :${PORT}`);
});
```

- [ ] **Step 3: Delete frontend legacy hook**

Run:

```bash
git rm src/hooks/useWebSocket.ts
```

- [ ] **Step 4: Delete unused message queue**

If `rg -n "MessageQueue|message-queue" server src -S` returns only `server/message-queue.ts`, run:

```bash
git rm server/message-queue.ts
```

- [ ] **Step 5: Remove `ws` dependency if unused**

Run:

```bash
rg -n "from \"ws\"|from 'ws'|WebSocketServer" . -S --glob '!node_modules/**'
```

If no runtime references remain, run:

```bash
npm uninstall ws @types/ws
```

- [ ] **Step 6: Verify**

Run:

```bash
npm run typecheck
npm run build
```

Expected: PASS and no references to `useWebSocket`, `WSMessage`, or `WebSocketServer` remain.

- [ ] **Step 7: Commit**

```bash
git add server src package.json package-lock.json
git commit -m "refactor: remove legacy websocket chat"
```

---

## Task 15: Final Integration And UX Acceptance

**Files:**
- Modify: `README.md`
- Modify: `AGENTS.md`
- Modify: `.env.example`
- Modify: `.gitignore` if new local DB files need ignore rules

**Interfaces:**
- Documents new DB/settings/chat/report workflows.
- Adds fallback environment variables.
- Confirms local setup path.

- [ ] **Step 1: Update `.env.example`**

Add:

```env
# Local SQLite database
DATABASE_URL=./amazonchat.db

# 32-byte secret for encrypting provider and Sorftime keys stored in DB.
# Generate with: openssl rand -base64 32
APP_ENCRYPTION_KEY=replace-with-32-byte-base64-key
```

Keep existing fallback variables:

```env
OPENAI_API_KEY=your-openai-api-key
CODEX_MODEL=gpt-5.4
OPENAI_BASE_URL=https://api.openai.com/v1
SORFTIME_MCP_KEY=your-sorftime-mcp-key
```

- [ ] **Step 2: Update `.gitignore`**

Add:

```gitignore
/amazonchat.db
/amazonchat.db-shm
/amazonchat.db-wal
```

- [ ] **Step 3: Update README**

Add sections:

```markdown
## System Settings

AmazonChat can read provider and Sorftime MCP configuration from the database. Use the System Settings page to save:

- Codex/OpenAI provider key, model, and base URL
- Sorftime MCP key

Stored secrets are encrypted with `APP_ENCRYPTION_KEY`. The frontend only receives masked previews.

Environment variables remain fallback values for local development.

## Conversations

Conversations are persisted in SQLite. Users can restore, rename, archive, or delete conversations. Deleting a conversation does not delete report files unless the delete dialog explicitly requests artifact deletion.
```

- [ ] **Step 4: Update AGENTS**

Add:

```markdown
## Runtime Configuration

Prefer database-backed settings for provider and Sorftime MCP credentials. Use `.env`, `.mcp.json`, and `.codex/config.toml` only as local fallbacks. Never print or return stored secret values.
```

- [ ] **Step 5: Manual acceptance test**

Run:

```bash
npm run db:migrate
npm run dev
```

Open the app and verify:

- System Settings saves AI provider config and shows only masked key preview.
- System Settings saves Sorftime MCP key and shows only masked preview.
- New conversation can be created.
- Sending a chat uses `/api/chat`, not `/ws`.
- Refreshing the browser restores the conversation.
- Conversation can be deleted.
- Report workspace lists existing reports.
- Opening a report shows Markdown/HTML cleanly.
- Tool events do not appear as raw JSON chat messages.

- [ ] **Step 6: Automated verification**

Run:

```bash
npm run test:unit
npm run typecheck
npm run build
python3 .agents/skills/category-selection/scripts/test_workflow_config.py
python3 .agents/skills/product-research/scripts/test_api_client_config.py
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add README.md AGENTS.md .env.example .gitignore
git commit -m "docs: document persisted workbench configuration"
```

---

## Rollout Strategy

1. Create a dev branch before implementation:

```bash
git switch -c dev/amazonchat-workbench-rebuild
```

2. Implement tasks in order. Do not start report/evidence UI until the database and conversation persistence are working.
3. Keep `/ws` alive only until Task 14. The old path is a migration bridge, not a long-term compatibility layer.
4. Keep `.env` fallback throughout the migration so local deployments are not blocked by the settings UI.
5. Use small commits after each task. Do not batch unrelated UI, DB, and streaming changes into one commit.

## Risk Register

- **AI SDK stream response in Express:** AI SDK examples often target Fetch `Response`. If direct piping fails, add a tiny `Readable.fromWeb(response.body)` adapter in `server/agent-ui/chat-route.ts`.
- **assistant-ui version mismatch:** Use the assistant-ui AI SDK runtime matching the installed AI SDK major version. If the package API differs, keep the backend stream contract and adapt the frontend runtime.
- **Codex event granularity:** Current `CodexAgentSession` only emits assistant text on item completion, not token-level deltas. The new protocol supports deltas, but initial implementation may stream per completed assistant item until Codex SDK events expose finer text updates.
- **Secret encryption key rotation:** This plan does not implement key rotation. Changing `APP_ENCRYPTION_KEY` will make existing secrets undecryptable. Document this explicitly.
- **Artifact deletion:** Deleting physical report files is dangerous. Default delete behavior must delete only conversation records; physical artifact deletion must require explicit confirmation.
- **Evidence completeness:** Existing reports may not have `evidence.json`. UI should show “暂无结构化证据” rather than failing.

## Self-Review

- Spec coverage: This plan covers frontend rebuild, mature chat streaming replacement, conversation persistence and deletion, system configuration stored in DB, encrypted AI/Sorftime credentials, report workspace, evidence provenance, and no-Go decision.
- Placeholder scan: No `TBD`, `TODO`, or “implement later” placeholders remain. Known risks are listed as explicit rollout risks.
- Type consistency: Backend DTO names and repository methods are consistent across tasks. Frontend API client functions match the routes produced by backend tasks.
- Scope control: The plan intentionally keeps authentication, multi-user tenancy, billing, and full Go migration out of scope. The database schema is compatible with future SaaS expansion but does not implement SaaS accounts in this phase.
