import { eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { appSettings, secretConfigs } from "../db/schema.js";
import { decryptSecret, normalizeEncryptionKey } from "../security/crypto.js";
import type { ProviderName } from "./defaults.js";

export interface RuntimeConfig {
  provider: ProviderName;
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

function getSettingJson<T>(key: string): T | null {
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

export function getRuntimeConfig(): RuntimeConfig {
  const providerSettings = getSettingJson<Partial<RuntimeConfig>>("provider") || {};
  const sorftimeSettings = getSettingJson<Partial<RuntimeConfig>>("sorftime") || {};
  const dbSettings: Partial<RuntimeConfig> = {
    ...providerSettings,
    ...sorftimeSettings,
    providerApiKey: getSecretValue("provider_api_key"),
    sorftimeMcpKey: getSecretValue("sorftime_mcp_key"),
  };

  return resolveRuntimeConfigFromSources({ dbSettings, env: process.env });
}
