export type AgentProviderName = "codex" | "claude";

export interface AgentMessage {
  type: "assistant" | "tool_use" | "result" | "error" | "session";
  content?: string;
  toolName?: string;
  toolInput?: unknown;
  success?: boolean;
  cost?: number;
  duration?: number;
  error?: string;
  sessionId?: string;
}

export interface AgentSessionLike {
  provider: AgentProviderName;
  providerSessionId: string | null;
  sendMessage(content: string): void;
  getOutputStream(): AsyncGenerator<AgentMessage>;
  close(): void;
}

export interface AgentRuntimeHealth {
  provider: AgentProviderName;
  model: string;
  hasProviderKey: boolean;
  hasSorftimeMcpKey: boolean;
  hasMcpConfig: boolean;
  hasCodexConfig: boolean;
}
