import { createAgentSession } from "./agents/provider.js";
import type { AgentMessage, AgentSessionLike } from "./agents/types.js";
import type { RuntimeConfig } from "./settings/runtime-config.js";

export type { AgentMessage as SDKMessage };

export class AgentSession implements AgentSessionLike {
  private inner: AgentSessionLike;

  constructor(runtimeConfig?: RuntimeConfig) {
    this.inner = createAgentSession(runtimeConfig);
  }

  get provider() {
    return this.inner.provider;
  }

  get providerSessionId() {
    return this.inner.providerSessionId;
  }

  get workspaceRoot() {
    return this.inner.workspaceRoot;
  }

  sendMessage(content: string) {
    return this.inner.sendMessage(content);
  }

  getOutputStream(): AsyncGenerator<AgentMessage> {
    return this.inner.getOutputStream();
  }

  close() {
    return this.inner.close();
  }
}
