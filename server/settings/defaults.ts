export type ProviderName = "codex" | "claude";

export interface ProviderDefault {
  provider: ProviderName;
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

export const PROVIDER_DEFAULT_MAP = Object.fromEntries(
  PROVIDER_DEFAULTS.map((item) => [item.provider, item]),
) as Record<ProviderName, ProviderDefault>;
