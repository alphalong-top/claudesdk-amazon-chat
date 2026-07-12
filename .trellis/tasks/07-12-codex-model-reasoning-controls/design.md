# Design

## Architecture Decision

Codex SDK remains the agent runtime. This change extends the existing runtime configuration and chat request path; it does not introduce a second model client or a parallel Responses API execution path.

## Shared Model Configuration

Create one backend-owned catalog for Codex choices:

- Models: `gpt-5.6-terra`, `gpt-5.6-sol`, `gpt-5.6-luna`
- Reasoning: `low`, `medium`, `high`, `xhigh`
- Defaults: `gpt-5.6-terra`, `xhigh`

The catalog supplies settings metadata, request validation, runtime fallback, and tests. This avoids independent frontend/backend lists drifting apart. Claude keeps its existing provider-specific model behavior and does not receive `modelReasoningEffort`.

## Configuration Precedence

For web chat, resolve each request in this order:

1. Database-backed provider configuration and encrypted secrets.
2. Valid request-level `model` and `reasoningEffort` overrides for the Codex provider only.
3. Backend Codex defaults when the database fields are absent.
4. Existing opt-in server fallback rules remain responsible only for missing server-side provider/MCP configuration.

Request overrides must be applied after secrets and Base URL are loaded, by copying only the two allowed fields. Never spread arbitrary browser payload fields into `RuntimeConfig`.

## Data Flow

### Settings default

1. `GET /api/settings` returns provider metadata, saved non-secret provider fields, masked secret previews, and supported model/reasoning options.
2. `SettingsPage` displays provider-aware model and reasoning controls.
3. `PUT /api/settings/provider` validates Codex selections and stores `reasoningEffort` with the existing provider JSON.
4. Secret write behavior is unchanged: a missing API key leaves the encrypted stored key untouched.

### Chat override

1. `AppShell` loads the effective defaults and initializes local chat execution preferences.
2. Compact selectors near the composer update local state only.
3. `DefaultChatTransport.prepareSendMessagesRequest` sends `{ execution: { model, reasoningEffort } }` with messages and conversation id.
4. `/api/chat` validates the execution object before creating persistent records.
5. The route copies valid choices into the database-backed `RuntimeConfig`.
6. The resolved configuration is passed to `AgentSession` or a direct workflow runner.
7. `CodexAgentSession` supplies both `model` and `modelReasoningEffort` to `startThread`.

## Persistence Contract

Add a nullable `reasoning_effort` column to `runs` through a Drizzle migration.

- New Codex runs write the resolved effort.
- Claude and historical rows may remain `null`.
- Run DTOs and `RunStatusData` expose `reasoningEffort?: string`.
- Existing model persistence remains unchanged.

Persisting the value on a run records what actually executed without turning chat-local selector state into another durable settings system.

## Frontend Behavior

- Use two compact `<select>` controls or the project's equivalent menu pattern near the composer.
- Model labels should distinguish Terra, Sol, and Luna while preserving the full model id in the option text/title.
- Reasoning labels map exactly:
  - Low -> `low`
  - Medium -> `medium`
  - High -> `high`
  - Extra high -> `xhigh`
- Disable execution selectors while a request is submitted/streaming so displayed values cannot diverge from the active run.
- Changing a selector affects future sends only and does not rewrite System Settings.
- On reload, initialize again from System Settings. Do not add localStorage or per-conversation preference persistence in this task.

## Validation And Error Handling

- Validate settings writes and chat overrides with shared backend helpers.
- Reject malformed `execution`, unknown models, unsupported effort, and Codex-only overrides under the Claude provider with a clear `400` error.
- Perform validation before `createConversation`, `appendMessage`, and `createRun` to avoid partial history.
- API keys and MCP credentials remain governed by existing `428` configuration checks.

## SDK Upgrade Gate

- Update the SDK through npm so both manifest and lockfile agree.
- Compile against its exported `ModelReasoningEffort` type rather than duplicating an unsafe wider type at the SDK boundary.
- Keep `max` disabled because SDK `0.144.1` does not expose it.
- If the package version available at implementation time is newer than `0.144.1`, inspect its exported type and changelog before choosing that newer release. Expanding UI options still requires explicit validation and an end-to-end run.

## Compatibility And Rollback

- Existing provider settings without `reasoningEffort` resolve to `xhigh`.
- Historical run records remain readable with a null reasoning value.
- Claude configuration and session construction keep current behavior.
- Rollback can hide the chat controls and stop sending overrides while leaving the nullable run column and saved settings field harmless.
- If the SDK upgrade causes agent-stream regressions, revert only the dependency version and retain the configuration/UI work behind the previous SDK-supported effort values.
