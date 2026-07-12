export interface SecretPreview {
  hasSecret: boolean;
  preview: string | null;
}

export interface SettingsPayload {
  defaults: {
    providers: Array<{
      provider: "codex" | "claude";
      label: string;
      defaultBaseUrl?: string;
      recommendedModels: string[];
      reasoningEfforts?: Array<{ value: string; label: string }>;
      defaultReasoningEffort?: string;
    }>;
  };
  provider: {
    provider: "codex" | "claude";
    model?: string;
    reasoningEffort?: string;
    baseUrl?: string;
    enabled?: boolean;
  };
  sorftime: {
    mcpUrl?: string;
    enabled?: boolean;
  };
  runtime: {
    webChatFallback: {
      enabled: boolean;
      ai: boolean;
      mcp: boolean;
      description: string;
    };
  };
  secrets: {
    providerApiKey: SecretPreview;
    sorftimeMcpKey: SecretPreview;
  };
}

export async function getSettings(): Promise<SettingsPayload> {
  const res = await fetch("/api/settings");
  if (!res.ok) throw new Error("Failed to load settings");
  return res.json();
}

export async function saveProviderSettings(input: {
  provider: "codex" | "claude";
  model?: string;
  reasoningEffort?: string;
  baseUrl?: string;
  apiKey?: string;
}): Promise<SecretPreview> {
  const res = await fetch("/api/settings/provider", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to save provider settings");
  const payload = await res.json();
  return payload.secret;
}

export async function saveSorftimeSettings(input: { mcpKey?: string; mcpUrl?: string }): Promise<SecretPreview> {
  const res = await fetch("/api/settings/sorftime", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("Failed to save Sorftime settings");
  const payload = await res.json();
  return payload.secret;
}

export async function testProviderSettings(): Promise<{ ok: boolean; message: string }> {
  const res = await fetch("/api/settings/provider/test", { method: "POST" });
  if (!res.ok) throw new Error("Failed to test provider settings");
  return res.json();
}

export async function testSorftimeSettings(): Promise<{ ok: boolean; message: string }> {
  const res = await fetch("/api/settings/sorftime/test", { method: "POST" });
  if (!res.ok) throw new Error("Failed to test Sorftime settings");
  return res.json();
}

export async function deleteSecret(key: "provider_api_key" | "sorftime_mcp_key"): Promise<void> {
  const res = await fetch(`/api/settings/secrets/${key}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete secret");
}
