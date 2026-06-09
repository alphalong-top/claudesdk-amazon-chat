import { createAgentSession } from "./agents/provider.js";
import type { AgentMessage, AgentSessionLike } from "./agents/types.js";

export type { AgentMessage as SDKMessage };

export class AgentSession implements AgentSessionLike {
  private inner = createAgentSession();

  get provider() {
    return this.inner.provider;
  }

  get providerSessionId() {
    return this.inner.providerSessionId;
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
