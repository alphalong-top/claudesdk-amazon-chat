# Codex Default Agent Design

## Goal

Make AmazonChat default to Codex while retaining Claude Agent SDK as a compatibility backend. The web UI, WebSocket protocol, report browser, and Amazon research skills should continue to work through a unified backend interface.

## User Requirements

- All changes happen on the new `codex-default-agent-dev` branch.
- Codex is the default agent backend.
- Claude remains available as a switchable compatibility backend.
- Skills are available to Codex through Codex-supported repository locations.
- MCP and credential configuration support both the existing scripts and Codex.
- The deployed project should remain understandable and configurable.

## Architecture

The server will expose one stable `AgentSession` interface to `server/index.ts`. Provider-specific behavior will move behind backend adapters:

- `codex` backend: default provider.
- `claude` backend: compatibility provider using the existing Claude Agent SDK query flow.

The provider is selected with `AGENT_PROVIDER`, defaulting to `codex` when unset.

```text
React UI
  -> WebSocket / REST
  -> server/index.ts
  -> AgentSession facade
  -> provider adapter
       - Codex adapter
       - Claude adapter
  -> Amazon skills + Sorftime data
```

## Backend Interface

Create a provider-neutral interface in `server/agents/types.ts`:

- `sendMessage(content: string): void`
- `getOutputStream(): AsyncGenerator<AgentMessage>`
- `close(): void`
- optional provider metadata such as provider name and session id

`server/index.ts` should consume only normalized `AgentMessage` objects. This avoids leaking Claude SDK message shapes or Codex SDK event shapes into the WebSocket layer.

## Codex Backend

The Codex backend should use `@openai/codex-sdk` when practical. It should:

- Start or resume a Codex thread per chat session.
- Run prompts against the current project workspace.
- Use workspace-write sandbox by default so skills can create reports.
- Feed the AmazonChat system prompt into each run through instructions or prompt prefix.
- Normalize final responses into `assistant_message`.
- Normalize visible tool/activity events into `tool_use` when the SDK exposes them.
- Emit a `result` message when a turn finishes.

If the Codex SDK event stream is less granular than the Claude stream, the first implementation may emit fewer tool events. The WebSocket contract should still remain stable.

## Claude Backend

The Claude backend should preserve the current behavior:

- `@anthropic-ai/claude-agent-sdk` remains supported.
- Existing `MessageQueue` behavior stays local to the Claude adapter.
- `allowedTools`, `settingSources`, `permissionMode`, and Claude-specific env vars stay in the Claude adapter.
- Claude is selected explicitly with `AGENT_PROVIDER=claude`.

## Skills Layout

Codex scans repository skills under `.agents/skills`. Claude currently uses `.claude/skills`.

The project should maintain both locations:

```text
.agents/skills/     # Codex primary skill location
.claude/skills/     # Claude compatibility skill location
```

The skill content should be kept functionally equivalent. Script path instructions must avoid hard-coding `.claude/skills`. Prefer commands relative to the active skill directory or project root:

```bash
python .agents/skills/category-selection/scripts/workflow.py "Sofas" US 20
```

Scripts that compute the project root by searching for `.claude` must also accept `.agents` or fall back to walking up to a directory containing `.mcp.json`, `package.json`, or `.git`.

## Codex Instructions

Add repository-level `AGENTS.md` with:

- AmazonChat purpose.
- Supported commands.
- Report directory expectations.
- Sorftime configuration rules.
- Secret handling rules.
- Verification commands.
- Provider selection rules.

This file is for Codex runtime behavior and agent contributors. It should not contain credentials.

## MCP Configuration

Keep `.mcp.json` because existing Python scripts read it directly.

Add `.codex/config.example.toml` with a Sorftime streamable HTTP MCP example:

```toml
[mcp_servers.sorftime]
url = "https://mcp.sorftime.com?key=REPLACE_WITH_SORFTIME_KEY"
```

At runtime, `entrypoint.sh` should generate local `.codex/config.toml` from `SORFTIME_MCP_KEY` when present. `.codex/config.toml` must be gitignored because it can contain secrets.

## Environment Variables

Default runtime configuration:

```env
AGENT_PROVIDER=codex
OPENAI_API_KEY=your-openai-key
CODEX_MODEL=gpt-5.4
SORFTIME_MCP_KEY=your-sorftime-mcp-key
PORT=3005
```

Claude compatibility configuration:

```env
AGENT_PROVIDER=claude
ANTHROPIC_API_KEY=your-anthropic-or-compatible-key
ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic
MODEL=deepseek-v4-flash
SORFTIME_MCP_KEY=your-sorftime-mcp-key
PORT=3005
```

`MODEL` remains Claude-specific. `CODEX_MODEL` is Codex-specific.

## REST Health

`/api/health` should report:

- selected provider
- model for selected provider
- whether the selected provider key appears configured
- Sorftime token/config availability without exposing values

## Docker And Deployment

Docker must copy:

- `.agents/`
- `.claude/`
- `.codex/config.example.toml`
- `AGENTS.md`

The runtime entrypoint must create:

- `.mcp.json`
- `.codex/config.toml`

from environment variables only. No generated secret file should be tracked.

## Documentation

Update `README.md` and deployment docs so a user can choose:

- default Codex setup
- Claude compatibility setup
- Sorftime key setup
- which directories are generated outputs

## Testing

Baseline commands:

```bash
npm run typecheck
npm run build
```

Provider tests should cover:

- provider selection defaults to Codex
- explicit Claude selection works
- health endpoint reports selected provider without leaking keys
- report scanning still works
- skill scripts can resolve project root from `.agents/skills`

## Risks

- Codex SDK event streaming may not match Claude SDK event streaming exactly. The implementation should normalize the stable subset first.
- Skills contain Claude-specific wording and paths. The migration must update instructions and scripts together.
- Running Codex in a web app gives the backend broad local workspace access. Basic Auth and sandbox configuration remain required in production.

## Decision

Proceed with a default-Codex, dual-backend implementation. Codex becomes the primary path, while Claude remains an explicit compatibility option.
