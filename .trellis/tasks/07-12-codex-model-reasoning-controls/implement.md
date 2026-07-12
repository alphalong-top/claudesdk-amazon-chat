# Implementation Plan

## Steps

1. Upgrade and verify the Codex SDK boundary
   - Run `npm install @openai/codex-sdk@latest` to update `package.json` and `package-lock.json`.
   - Inspect the installed exported `ModelReasoningEffort` union and SDK release notes/types.
   - Confirm `modelReasoningEffort: "xhigh"` remains supported; do not widen with casts for `max`.

2. Centralize provider execution options
   - Extend `server/settings/defaults.ts` with Codex model options, reasoning options, and `gpt-5.6-terra`/`xhigh` defaults.
   - Extend `RuntimeConfig` with an optional/provider-aware reasoning field.
   - Update local and web fallback resolution plus tests for missing, database, and opt-in environment configurations.

3. Persist and expose the default setting
   - Validate `PUT /api/settings/provider` payloads before storing them.
   - Save `reasoningEffort` in the existing non-secret provider JSON.
   - Return supported choices/default metadata from `GET /api/settings`.
   - Update settings API types and `SettingsPage` controls.
   - Add route and DOM tests for save/reload, invalid values, provider switching, and unchanged masked-secret behavior.

4. Add request-scoped execution controls
   - Load execution defaults in `AppShell` without reading secret values.
   - Add model/reasoning props and compact selectors to `ChatWorkspace` near the composer.
   - Disable selectors during active execution.
   - Include only `{ model, reasoningEffort }` under a dedicated `execution` request field.
   - Add DOM/transport tests that verify selection, outgoing request values, fallback initialization, and busy state.

5. Validate and resolve chat execution configuration
   - Parse and validate `execution` at the top of `/api/chat`.
   - Reject invalid values before creating a conversation/message/run.
   - Overlay only validated model/reasoning fields onto the server-resolved runtime config.
   - Ensure direct workflow runners and normal `AgentSession` paths receive the same resolved configuration.
   - Add chat-route tests for valid overrides, default fallback, invalid payload atomicity, and inability to override secrets/Base URL/provider.

6. Pass reasoning into Codex SDK
   - Set `modelReasoningEffort` in `CodexAgentSession.startThread` for Codex runtimes.
   - Keep Claude construction unchanged.
   - Add a constructor seam or focused helper test proving the selected values reach `startThread` without weakening the SDK type.

7. Record effective execution choices
   - Add a nullable `reasoning_effort` runs column with a generated Drizzle migration and metadata updates.
   - Update run repository inputs/DTOs and relevant API/frontend types.
   - Include reasoning in run-status events and active activity UI.
   - Add migration/repository/recovery tests, including historical null rows.

8. Regression and production validation
   - Run targeted tests for settings, runtime config, chat route, Codex agent construction, runs, `AppShell`, and `ChatWorkspace`.
   - Run `npm run typecheck`.
   - Run `npm run build`.
   - Start or restart the service only after the existing unrelated dirty-worktree task is safely separated/committed.
   - Check `/api/health`, System Settings reload, a normal chat run, and one direct workflow run using Terra + xhigh.
   - Verify the persisted run reports the same model/reasoning shown in the UI.

## Planned Validation Commands

```bash
npx tsx --test server/settings/runtime-config.test.ts server/routes/settings.test.ts
npx tsx --test server/agent-ui/chat-route.test.ts server/agents/codex-agent.test.ts server/db/repositories/runs.test.ts
npx tsx --test src/features/settings/SettingsPage.dom.test.tsx src/features/chat/ChatWorkspace.dom.test.tsx src/app/AppShell.dom.test.tsx
npm run typecheck
npm run build
```

Use the repository's actual settings route test filename if it differs, and add it if no route-level coverage exists.

## Risky Files And Coordination

- `server/agents/codex-agent.ts`, `src/app/AppShell.tsx`, and `src/features/chat/ChatWorkspace.tsx` already contain uncommitted work from the report/chat layout task. Re-read and preserve those changes before editing.
- `server/settings/runtime-config.ts` owns secret precedence; request overrides must not bypass its web fallback rules.
- `server/agent-ui/chat-route.ts` must validate before persistence and apply the same resolved config to both route branches.
- The database migration must be additive and nullable to avoid historical data rewrites.

## Rollback Points

- SDK regression: restore the previous SDK dependency/lockfile while keeping supported configuration code disabled until retested.
- UI regression: hide request-level selectors and rely on System Settings defaults.
- Persistence regression: stop exposing the optional field; the additive nullable column can remain.
- Runtime mismatch: reject overrides and use database defaults rather than silently running a different model or effort.

## Start Gate

- Review PRD, design, and this implementation plan with the user.
- Do not run `task.py start` or edit product code until the user approves implementation.
