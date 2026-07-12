# Upgrade Codex models and chat reasoning controls

## Goal

Keep Codex SDK as AmazonChat's core browser-agent runtime while upgrading it to the latest verified release and letting users select the GPT-5.6 model and supported reasoning effort from the chat workspace. The deployed default must be `gpt-5.6-terra` with `xhigh` reasoning.

## Background

- AmazonChat currently uses `@openai/codex-sdk` as the agent runtime for tool calls, Sorftime MCP access, business skills, file/command execution, streamed events, and report generation.
- The installed SDK is `@openai/codex-sdk@0.142.5`. The latest npm release verified during planning on 2026-07-12 is `0.144.1`.
- OpenAI's GPT-5.6 guide identifies `gpt-5.6-sol`, `gpt-5.6-terra`, and `gpt-5.6-luna`. It defines reasoning efforts including `low`, `medium`, `high`, `xhigh`, and `max`.
- The public TypeScript type in Codex SDK `0.144.1` still exposes only `minimal`, `low`, `medium`, `high`, and `xhigh`. `max` must not be advertised until the SDK supports it and an end-to-end run has been verified.
- `Ultra` is a Codex multi-agent/delegation mode, not a reasoning-effort value. It is outside this selector.
- Browser API keys, Base URL, and Sorftime MCP credentials remain database-backed server settings. A chat request may override only non-secret model execution choices.

## Requirements

- R1. Retain Codex SDK as the core Codex agent runtime. Do not replace it with direct Responses API orchestration.
- R2. Upgrade `@openai/codex-sdk` from `0.142.5` to the latest verified compatible release (`0.144.1` at planning time), updating the lockfile through npm.
- R3. Change the unset/new-install Codex defaults to:
  - model: `gpt-5.6-terra`
  - reasoning effort: `xhigh`
- R4. Add an explicit `reasoningEffort` field to the shared runtime configuration and carry it into `Codex.startThread({ modelReasoningEffort })`.
- R5. Store the administrator-selected default reasoning effort alongside provider/model/Base URL in System Settings. Existing stored secrets must remain untouched and must never be returned to the browser.
- R6. System Settings must use constrained selectors for known Codex models and reasoning efforts while preserving Claude-compatible model configuration behavior.
- R7. The chat workspace must provide compact model and reasoning selectors close to the composer. The initial values come from the effective database-backed defaults.
- R8. Chat selections apply as non-secret overrides to subsequent requests without mutating System Settings. The request body may contain only validated model and reasoning values; it must not override provider credentials, Base URL, or MCP configuration.
- R9. Server-side validation must allow the supported GPT-5.6 Codex choices and reject unsupported/invalid model or reasoning values before creating a conversation, message, or run.
- R10. The resolved model and reasoning effort must be used consistently by normal Codex agent runs and direct workflow runners that perform model-backed judgment.
- R11. Persist the effective reasoning effort on each run, return it through run/conversation APIs, and show it with the model in active-run status where space permits.
- R12. Preserve existing conversation recovery, cancellation, report binding, streaming, provider-secret precedence, and Claude compatibility.
- R13. Do not expose `max` until the installed SDK's public type/runtime supports it and a real test run succeeds. Do not present `Ultra` as a reasoning option.

## Acceptance Criteria

- [x] `package.json` and `package-lock.json` use the latest verified Codex SDK release.
- [x] With no saved provider model/reasoning setting, web and local Codex runtime configuration resolves to `gpt-5.6-terra` and `xhigh`.
- [x] System Settings can save and reload the default Codex model and reasoning effort without changing or exposing saved secrets.
- [x] The chat workspace offers `gpt-5.6-luna`, `gpt-5.6-sol`, and `gpt-5.6-terra` model choices.
- [x] The chat workspace offers `low`, `medium`, `high`, and `xhigh` reasoning choices with clear labels; `max` and `Ultra` are absent.
- [x] A chat request with a valid override creates a run with the selected values and starts Codex with the same model and `modelReasoningEffort`.
- [x] A missing override uses the database-backed System Settings default.
- [x] Invalid model/reasoning overrides return `400` before conversation, message, or run persistence.
- [x] Browser overrides cannot change API keys, Base URL, provider, or Sorftime MCP credentials.
- [x] Conversation recovery and run-status payloads include the persisted effective reasoning effort.
- [x] Claude-compatible runs continue without receiving Codex-only reasoning options.
- [x] Targeted unit/DOM tests, `npm run typecheck`, and `npm run build` pass.

## Out Of Scope

- Replacing Codex SDK with the Responses API or rebuilding the agent/tool loop.
- Implementing Codex `Ultra` or multi-agent delegation.
- Exposing `max` through untyped casts or undocumented SDK configuration.
- Changing prompts solely to take advantage of GPT-5.6 behavior.
- Migrating historical run rows to guess a reasoning effort that was not recorded.

## Source Notes

- OpenAI GPT-5.6 guide: `https://developers.openai.com/api/docs/guides/latest-model.md`
- npm package checked during planning: `@openai/codex-sdk@0.144.1`
