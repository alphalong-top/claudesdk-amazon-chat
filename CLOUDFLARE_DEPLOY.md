# AmazonChat Cloudflare 上线操作文档

## 前提条件

1. Cloudflare 账户。
2. Node.js 18+。
3. 默认 Codex 后端需要 `OPENAI_API_KEY`，或可用的 Codex CLI 认证环境。
4. Amazon 数据调研需要 Sorftime MCP key。

> 本地 `wrangler dev` 需要 Docker；线上 `wrangler deploy` 由 Cloudflare 构建容器镜像。

## 架构

```text
用户浏览器 <-WebSocket-> Cloudflare Worker / Durable Object
  -> sandbox.fetch()
  -> Docker container
  -> Express + Agent backend selector
  -> Codex backend (default) / Claude backend (compatibility)
  -> .agents/skills + Python scripts + Sorftime MCP
```

## .env 配置

默认 Codex：

```env
AGENT_PROVIDER=codex
OPENAI_API_KEY=your-openai-api-key
CODEX_MODEL=gpt-5.4
OPENAI_BASE_URL=https://api.openai.com/v1
SORFTIME_MCP_KEY=your-sorftime-mcp-key
PORT=3000
```

Claude 兼容模式：

```env
AGENT_PROVIDER=claude
ANTHROPIC_API_KEY=your-anthropic-or-compatible-key
ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic
MODEL=deepseek-v4-flash
SORFTIME_MCP_KEY=your-sorftime-mcp-key
PORT=3000
```

`.env` 不提交 git。容器启动时 `entrypoint.sh` 会根据 `SORFTIME_MCP_KEY` 生成 `.mcp.json` 和 `.codex/config.toml`。

## 部署步骤

```bash
cd amazon-chat
npm install
npm run build
cd cloudflare
npm install
npx wrangler deploy
```

首次部署需要等待容器镜像构建和启动。

## 验证

1. 打开 Worker URL。
2. 页面右上角显示“已连接”。
3. 请求 `/api/health`，确认：
   - `env.provider` 为 `codex`。
   - `env.hasProviderKey` 为 `true`。
   - `env.hasSorftimeMcpKey` 或 `env.hasMcpConfig` 为 `true`。
4. 输入测试命令：`/review-analysis B000RHMWBQ US`。

## 报告路径

Worker 需要代理这些容器路径：

- `/reports/`
- `/review-analysis-reports/`
- `/category-reports/`
- `/keyword-reports/`
- `/product-research-reports/`

## 常见问题

### WebSocket 显示断开

容器可能还在启动。等待 1-2 分钟后刷新页面。

### Codex 提示认证失败

检查 `.env` 是否包含 `OPENAI_API_KEY`，或确认 Codex CLI 在容器环境里可认证。

### Sorftime 数据获取失败

检查 `SORFTIME_MCP_KEY` 是否有效。容器启动日志应出现 `.mcp.json generated` 和 `.codex/config.toml generated`。

### 报告文件丢失

Cloudflare Sandbox 容器文件系统是临时的。生产环境建议迁移到 R2 或其他持久存储。
