# Implementation plan

## Checklist

1. Read backend/frontend Trellis specs before editing.
2. Add repository support for latest run per conversation and tool events in conversation detail.
3. Extend frontend API types and restoration logic to consume latest run/tool events.
4. Add polling for running restored conversations.
5. Build a keyword command parser/reuse existing command validation where possible.
6. Implement backend keyword workflow runner using the existing keyword script and artifact binding.
7. Route `/keyword-research` in `/api/chat` to the direct runner while keeping non-command chat on Codex.
8. Add tests:
   - conversation detail includes latest run and tool events
   - AppShell restores running state from conversation detail
   - AppShell polls a restored running conversation until terminal
   - keyword command direct runner path does not instantiate Codex for `/keyword-research`
   - runner records progress, terminal status, and binds artifacts
   - Web Codex fallback uses an isolated generated workspace containing business skills but no Trellis/git/source development context
   - cancelled runs cannot be overwritten by late agent completion/failure handlers
9. Run validation:
   - `npm run typecheck`
   - `npm run build`
   - `npm run test:unit`
10. Deploy with service restart and health check.

## Risk points

- Do not print secrets from child process output. Use existing redaction helpers.
- Avoid breaking AI SDK stream protocol in `/api/chat`.
- Keep Codex agent capability for non-command consultation, but do not keep the old repository-root working directory.
- Treat `.tmp/web-agent-workspace` as generated runtime cache, not a maintained second source of configuration.
- Do not revert unrelated dirty Trellis/bootstrap files.

## First-scope limitation

Only `/keyword-research` is direct-runner in this task. The runner interface should support future workflow additions, but do not attempt to convert every command in the first pass.
