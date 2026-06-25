export interface SecretPreview {
  hasSecret: boolean;
  preview: string | null;
}

export interface SettingsPayload {
  provider: {
    provider: "codex" | "claude";
    model: string;
    baseUrl?: string;
  };
  sorftime: {
    mcpUrl?: string;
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
