export type ProviderName = "codex" | "claude";

export const DEFAULT_CODEX_MODEL = "gpt-5.6-terra";
export const DEFAULT_CODEX_REASONING_EFFORT = "xhigh";

export const CODEX_MODELS = [
  "gpt-5.6-terra",
  "gpt-5.6-sol",
  "gpt-5.6-luna",
] as const;

export const CODEX_REASONING_EFFORTS = ["low", "medium", "high", "xhigh"] as const;

export type CodexModel = (typeof CODEX_MODELS)[number];
export type CodexReasoningEffort = (typeof CODEX_REASONING_EFFORTS)[number];

export function isCodexModel(value: unknown): value is CodexModel {
  return typeof value === "string" && (CODEX_MODELS as readonly string[]).includes(value);
}

export function isCodexReasoningEffort(value: unknown): value is CodexReasoningEffort {
  return typeof value === "string" && (CODEX_REASONING_EFFORTS as readonly string[]).includes(value);
}

export interface ProviderDefault {
  provider: ProviderName;
  label: string;
  defaultBaseUrl?: string;
  recommendedModels: string[];
  reasoningEfforts?: Array<{ value: CodexReasoningEffort; label: string }>;
  defaultReasoningEffort?: CodexReasoningEffort;
}

export const PROVIDER_DEFAULTS: ProviderDefault[] = [
  {
    provider: "codex",
    label: "Codex / OpenAI",
    defaultBaseUrl: "https://api.openai.com/v1",
    recommendedModels: [...CODEX_MODELS],
    reasoningEfforts: [
      { value: "low", label: "Low" },
      { value: "medium", label: "Medium" },
      { value: "high", label: "High" },
      { value: "xhigh", label: "Extra high" },
    ],
    defaultReasoningEffort: DEFAULT_CODEX_REASONING_EFFORT,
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
