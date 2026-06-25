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

Sorftime MCP is the market data source. Do not invent market data when the MCP endpoint is unavailable. Prefer database-backed settings, then `SORFTIME_MCP_KEY` together with generated `.mcp.json` or `.codex/config.toml`.

## Runtime Configuration

Provider and Sorftime MCP credentials may be saved from the System Settings page. Stored secrets are encrypted in SQLite and the frontend must only receive `hasSecret` and masked previews. Use `.env`, `.mcp.json`, and `.codex/config.toml` only as local fallbacks. Never print or return stored secret values.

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

When the web UI cannot show a generated report, copy or link the final report into `reports/` or `review-analysis-reports/`.
Do not duplicate normal product-research output into `reports/`; its canonical directory is `product-research-reports/`.

Report conclusions must distinguish `数据源`, `脚本统计`, and `AI 判断`. VOC summaries, barrier assessments, decision scores, and final recommendations are agent judgments or computed metrics unless explicitly present as raw Sorftime source fields.

## Secrets

Never commit or print API keys. `.env`, `.mcp.json`, and `.codex/config.toml` are local runtime files.

## Verification

Run these after TypeScript or server changes:

```bash
npm run typecheck
npm run build
```
