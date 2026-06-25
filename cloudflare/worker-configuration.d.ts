interface Env {
  ChatSandbox: DurableObjectNamespace;
  ChatProxy: DurableObjectNamespace;
  ASSETS: Fetcher;

  // Runtime keys
  OPENAI_API_KEY: string;
  CODEX_API_KEY: string;
  SORFTIME_MCP_KEY: string;

  // Vars
  AGENT_PROVIDER: string;
  CODEX_MODEL: string;
  MODEL: string;
  ANTHROPIC_API_KEY: string;
  ANTHROPIC_BASE_URL: string;
}
