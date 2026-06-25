#!/bin/bash
set -e

# Load .env into shell environment (for generating config files)
set -a
source .env 2>/dev/null || true
set +a

# Generate MCP config from Sorftime MCP key.
if [ -n "$SORFTIME_MCP_KEY" ]; then
  mkdir -p .codex
  cat > .mcp.json << MCPEOF
{
  "mcpServers": {
    "sorftime": {
      "url": "https://mcp.sorftime.com?key=${SORFTIME_MCP_KEY}"
    }
  }
}
MCPEOF
  echo "[entrypoint] .mcp.json generated"

  cat > .codex/config.toml << CODEXEOF
[mcp_servers.sorftime]
url = "https://mcp.sorftime.com?key=${SORFTIME_MCP_KEY}"
startup_timeout_sec = 20
tool_timeout_sec = 120
CODEXEOF
  echo "[entrypoint] .codex/config.toml generated"
fi

echo "[entrypoint] Starting server on port ${PORT:-3000}..."
exec npx tsx server/index.ts
