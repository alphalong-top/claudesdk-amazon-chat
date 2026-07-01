# AmazonChat Agent Instructions

## Purpose

AmazonChat is an AI Amazon seller research web app. It uses chat commands to run Amazon product, category, keyword, review, and product-research workflows.

## Default Backend

- Default provider is Codex.
- Use `AGENT_PROVIDER=codex` unless the user explicitly asks for Claude compatibility.
- Use `AGENT_PROVIDER=claude` only for the legacy Claude Agent SDK backend.

## Commands

- `/amazon-analyse {ASIN} {site}`
- `/review-analysis {ASIN} {site}`
- `/keyword-research {ASIN} {site}`
- `/category-selection {category-or-nodeId} {site} --limit N`
- `/product-research "{keyword}" {site}`

Supported sites: `US`, `GB`, `DE`, `FR`, `IN`, `CA`, `JP`, `ES`, `IT`, `MX`, `AE`, `AU`, `BR`, `SA`.

## Data Source

Sorftime MCP is the market data source. Do not invent market data when the MCP endpoint is unavailable.

For Web chat, Sorftime MCP must come from the database-backed System Settings secret by default. If it is missing, `/api/chat` must stop and prompt the browser user to configure it unless server fallback is explicitly enabled.

For direct Codex runs launched inside this project and CLI skill fallback workflows, use `SORFTIME_MCP_KEY` together with generated `.mcp.json` or `.codex/config.toml`.

## Runtime Configuration

Provider and Sorftime MCP credentials may be saved from the System Settings page. Stored secrets are encrypted in SQLite and the frontend must only receive `hasSecret` and masked previews. Never print or return stored secret values.

Web chat must use the provider API key saved from the frontend settings page by default. Do not let `/api/chat` fall back to `.env`, server-side Codex login, `OPENAI_API_KEY`, `CODEX_API_KEY`, or `ANTHROPIC_API_KEY` unless `WEB_CHAT_ALLOW_SERVER_CONFIG_FALLBACK=true` or `WEB_CHAT_ALLOW_SERVER_AI_FALLBACK=true`.

Web chat must also use the Sorftime MCP key saved from the frontend settings page by default. Do not let `/api/chat` fall back to `.env`, `SORFTIME_MCP_KEY`, `.mcp.json`, or `.codex/config.toml` when the browser user has not configured it unless `WEB_CHAT_ALLOW_SERVER_CONFIG_FALLBACK=true` or `WEB_CHAT_ALLOW_SERVER_MCP_FALLBACK=true`.

Server fallback is opt-in and off by default. When enabled, database-backed settings still win; server-side AI/MCP config is only a fallback for missing frontend settings.

The backend `.env` AI configuration is for local Codex runs launched directly inside this project and for operational diagnostics, not for browser users. The local Codex path can use all five project commands through `AGENTS.md` and `.agents/skills/`.

## UI Display Rules

User-facing conversation titles, report names, folder paths, source paths, commands, and workflow parameters must be stored and transported in full. The UI may visually truncate long labels to protect layout, but every truncated primary label must provide a way to view the full value, such as `title` tooltip, an expandable detail view, or opening the item. Do not create server-side string truncation with `...` for these primary labels. Masked secret previews are the exception.

## Production Deployment

The live site is `https://amz-chat.alphalong.top/`.

- Caddy config: `/etc/caddy/Caddyfile`
- Caddy reverse proxy target: `127.0.0.1:3005`
- systemd service: `amz-chat.service`
- Service working directory: `/root/repos/alphalong-top/claudesdk-amazon-chat`
- Service command: `node dist/server/index.js`

Deploy current code with:

```bash
npm install
npm run build
systemctl restart amz-chat.service
curl -sS http://127.0.0.1:3005/api/health
```

The public domain is protected by Caddy Basic Auth. Do not edit or print the Basic Auth hash unless explicitly asked. Do not change Caddy unless the domain, auth policy, or upstream port changes.

## Reports

Write reports under:

- `reports/`
- `review-analysis-reports/`
- `category-reports/`
- `keyword-reports/`
- `product-research-reports/`

Use one unique run directory per workflow execution:

- `/amazon-analyse {ASIN} {site}` -> `reports/analysis_{ASIN}_{site}_YYYYMMDD_HHMMSS/`
- `/review-analysis {ASIN} {site}` -> `review-analysis-reports/{ASIN}_{site}_YYYYMMDD_HHMMSS/`
- `/category-selection {category-or-nodeId} {site}` -> `category-reports/{category_slug}_{site}_YYYYMMDD_HHMMSS/`
- `/keyword-research {ASIN} {site}` -> `keyword-reports/{ASIN}_{site}_YYYYMMDD_HHMMSS/`
- `/product-research "{keyword}" {site}` -> `product-research-reports/{keyword_slug}_{site}_YYYYMMDD_HHMMSS/`

Do not reuse or overwrite a same-day folder for repeated research of the same object.
File and folder names must be ASCII-only. Store non-English category names or keywords in report content or metadata, not in paths.

When the web UI cannot show a generated report, copy or link the final report into `reports/` or `review-analysis-reports/`.
Do not duplicate normal product-research output into `reports/`; its canonical directory is `product-research-reports/`.

Report conclusions must distinguish `数据源`, `脚本统计`, and `AI 判断`. VOC summaries, barrier assessments, decision scores, and final recommendations are agent judgments or computed metrics unless explicitly present as raw Sorftime source fields.

Every new report folder should include `evidence.json` when source or computed data exists. `product-research`, `category-selection`, and `keyword-research` generate it from their workflow scripts; `review-analysis` and `amazon-analyse` provide `scripts/evidence_manifest.py` for agent-guided workflows after structured data is saved.

The web UI report entry is the report workbench/artifact package view. Legacy `?report=` links should resolve into `?workspace=reports&open=...`; do not add new standalone report readers that bypass evidence/source panels.

## Secrets

Never commit or print API keys. `.env`, `.mcp.json`, and `.codex/config.toml` are local runtime files.

## Verification

Run these after TypeScript or server changes:

```bash
npm run typecheck
npm run build
```
<!-- TRELLIS:START -->
# Trellis Instructions

These instructions are for AI assistants working in this project.

This project is managed by Trellis. The working knowledge you need lives under `.trellis/`:

- `.trellis/workflow.md` — development phases, when to create tasks, skill routing
- `.trellis/spec/` — package- and layer-scoped coding guidelines (read before writing code in a given layer)
- `.trellis/workspace/` — per-developer journals and session traces
- `.trellis/tasks/` — active and archived tasks (PRDs, research, jsonl context)

If a Trellis command is available on your platform (e.g. `/trellis:finish-work`, `/trellis:continue`), prefer it over manual steps. Not every platform exposes every command.

If you're using Codex or another agent-capable tool, additional project-scoped helpers may live in:
- `.agents/skills/` — reusable Trellis skills
- `.codex/agents/` — optional custom subagents

Managed by Trellis. Edits outside this block are preserved; edits inside may be overwritten by a future `trellis update`.

<!-- TRELLIS:END -->
