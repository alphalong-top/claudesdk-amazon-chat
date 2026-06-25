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

Sorftime MCP is the market data source. Do not invent market data when the MCP endpoint is unavailable. Use `SORFTIME_MCP_KEY` together with generated `.mcp.json` or `.codex/config.toml`.

## Reports

Write reports under:

- `reports/`
- `review-analysis-reports/`
- `category-reports/`
- `keyword-reports/`
- `product-research-reports/`

When the web UI cannot show a generated report, copy or link the final report into `reports/` or `review-analysis-reports/`.
Do not duplicate normal product-research output into `reports/`; its canonical directory is `product-research-reports/`.

## Secrets

Never commit or print API keys. `.env`, `.mcp.json`, and `.codex/config.toml` are local runtime files.

## Verification

Run these after TypeScript or server changes:

```bash
npm run typecheck
npm run build
```
