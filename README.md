# AmazonChat - AI 亚马逊卖家调研助手

AmazonChat 是一个聊天式 Amazon 选品和竞品调研工具。默认使用 **Codex** 作为 Agent 后端，同时保留 **Claude Agent SDK** 兼容模式。用户在网页里输入命令或自然语言，Agent 会调用 Amazon skills、Sorftime MCP 和本地 Python 脚本生成报告。

## 架构

```text
用户浏览器 (React + Tailwind)
    <-> AI SDK UI message stream + REST API
Express Server (port 3005)
    <-> SQLite (conversations, settings, artifacts, evidence)
    <-> Agent backend selector
Codex backend (default) / Claude Agent SDK backend (compatibility)
    <-> .agents/skills + Python scripts
    <-> Sorftime MCP endpoint
```

## 核心功能

- **竞品分析**：输入 ASIN，对 Listing、评论、关键词和市场动态做四维分析。
- **评论分析**：聚类差评痛点、退货原因、改进建议和客服模板。
- **关键词调研**：采集并分类 2000+ 关键词，输出 Markdown、CSV 和 HTML。
- **品类选品**：用五维评分模型分析类目市场机会。
- **深度选品决策**：围绕关键词/品类做数据采集、VOC、壁垒和进入建议。
- **持久化会话**：会话、消息、运行状态和工具事件保存到 SQLite，可恢复和删除。
- **系统配置**：网页里保存前端聊天专用 AI Provider 和 Sorftime MCP 配置，密钥后端加密保存，前端只显示 masked preview。主工作台内可用常驻入口打开配置面板，不会卸载当前聊天。
- **报告工作台**：将 `reports/`、`review-analysis-reports/`、`category-reports/`、`keyword-reports/`、`product-research-reports/` 聚合成“调研产物包”，支持 Markdown/HTML/JSON/CSV 查看。报告从主工作台内覆盖层打开，关闭后回到原聊天界面。
- **证据链标注**：报告页区分 `数据源`、`脚本统计`、`AI 判断`。存在 `evidence.json` 时，结论可点击跳转到源数据；历史报告没有结构化证据时会明确提示无法逐条追源。

新报告应包含 `## 证据与口径` 和 `evidence.json`。`product-research`、`category-selection`、`keyword-research` 会在本地脚本中自动写入 evidence；`review-analysis` 和 `amazon-analyse` 提供 `scripts/evidence_manifest.py`，生成结构化数据后运行该脚本落盘证据链。

## 命令

| 功能 | 命令 |
|---|---|
| 竞品分析 | `/amazon-analyse {ASIN} {站点}` |
| 评论分析 | `/review-analysis {ASIN} {站点}` |
| 关键词调研 | `/keyword-research {ASIN} {站点}` |
| 品类选品 | `/category-selection {品类或nodeId} {站点} --limit N` |
| 深度选品 | `/product-research "{关键词}" {站点}` |

支持站点：`US`, `GB`, `DE`, `FR`, `IN`, `CA`, `JP`, `ES`, `IT`, `MX`, `AE`, `AU`, `BR`, `SA`。

## 配置

创建 `.env`：

```env
AGENT_PROVIDER=codex
DATABASE_URL=./amazonchat.db
APP_ENCRYPTION_KEY=replace-with-32-byte-base64-key
OPENAI_API_KEY=your-openai-api-key
CODEX_MODEL=gpt-5.6-terra
CODEX_REASONING_EFFORT=xhigh
OPENAI_BASE_URL=https://api.openai.com/v1
SORFTIME_MCP_KEY=your-sorftime-mcp-key
# 可选：允许 Web 聊天使用后端 AI/MCP 配置兜底，默认关闭。
# WEB_CHAT_ALLOW_SERVER_CONFIG_FALLBACK=false
PORT=3005
```

`SORFTIME_MCP_KEY` 是 Sorftime MCP key。启动脚本会用它生成：

- `.mcp.json`：给现有 Python 脚本读取。
- `.codex/config.toml`：给 Codex MCP 配置读取。

Claude 兼容模式：

```env
AGENT_PROVIDER=claude
ANTHROPIC_API_KEY=your-anthropic-or-compatible-key
ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic
MODEL=deepseek-v4-flash
SORFTIME_MCP_KEY=your-sorftime-mcp-key
PORT=3005
```

不要提交 `.env`、`.mcp.json`、`.codex/config.toml`。

网页聊天必须在 `系统配置` 中保存：

- 前端聊天专用 AI Provider API Key。
- 前端聊天专用 Sorftime MCP Key。

默认情况下，Web `/api/chat` 不会使用 `.env`、服务器 Codex 登录态、后端默认 AI key、`.mcp.json` 或 `.codex/config.toml` 作为兜底。缺少 AI key 或 Sorftime MCP key 时，页面会提示用户先打开系统配置。

如果你明确希望浏览器用户共享后端配置，可以在服务端设置：

```env
WEB_CHAT_ALLOW_SERVER_CONFIG_FALLBACK=true
```

也可以分开控制：

```env
WEB_CHAT_ALLOW_SERVER_AI_FALLBACK=true
WEB_CHAT_ALLOW_SERVER_MCP_FALLBACK=true
```

打开后，Web chat 会优先用数据库里的前端系统配置；缺失时才回退到服务器 `.env` 的 AI/MCP 配置。MCP fallback 还会尝试读取本地 `.mcp.json` 和 `.codex/config.toml`。这会让所有浏览器用户共享服务器侧额度和数据源权限，生产环境应谨慎开启。

`.env` 中的 AI 配置用于：

- 在项目目录直接打开 Codex 时给本地 agent 使用。
- 服务健康检查和本地运维诊断。
- 本地 Codex/脚本备用路径的 Sorftime MCP fallback（`SORFTIME_MCP_KEY`、`.mcp.json`、`.codex/config.toml`）。

## 获取 Sorftime MCP Key

1. 打开 `https://www.sorftime.com/en-US/mcp`。
2. 注册或登录。
3. 激活或购买 MCP 服务。
4. 复制 MCP URL 或 key。URL 形如 `https://mcp.sorftime.com?key=...`。
5. 将 `key=` 后面的值填入 `.env` 的 `SORFTIME_MCP_KEY`。

## 快速开始

```bash
npm install
npm run dev
```

生产构建：

```bash
npm run build
npm start
```

健康检查：

```bash
curl -sS http://127.0.0.1:3005/api/health
```

返回里的 `env.provider` 应为 `codex`，`hasProviderKey` 和 `hasSorftimeMcpKey` 应为 `true`。

## 生产部署

当前线上入口：

- 域名：`https://amz-chat.alphalong.top/`
- 反代：Caddy，配置文件 `/etc/caddy/Caddyfile`
- Caddy upstream：`127.0.0.1:3005`
- 进程管理：systemd service `amz-chat.service`
- 工作目录：`/root/repos/alphalong-top/claudesdk-amazon-chat`
- 启动命令：`node dist/server/index.js`

部署当前仓库版本：

```bash
cd /root/repos/alphalong-top/claudesdk-amazon-chat
npm install
npm run build
systemctl restart amz-chat.service
```

验证：

```bash
systemctl status amz-chat.service --no-pager
curl -sS http://127.0.0.1:3005/api/health
```

域名通过 Caddy Basic Auth 保护；浏览器打开 `https://amz-chat.alphalong.top/` 后输入凭据访问。除非端口或域名变更，部署应用代码不需要修改 Caddy。

## 项目结构

```text
amazon-chat/
├── AGENTS.md                       # Codex 项目指令
├── .agents/skills/                 # Codex 主技能目录
├── .claude/skills/                 # Claude 兼容技能目录
├── .codex/config.example.toml      # Codex MCP 配置模板
├── server/
│   ├── index.ts                    # Express HTTP API
│   ├── db/                         # SQLite schema, migrations, repositories
│   ├── agent-ui/                   # AI SDK stream adapters
│   ├── reports/                    # artifact scan/ingest/evidence parser
│   ├── agent-client.ts             # provider facade
│   └── agents/                     # codex/claude backend adapters
├── src/                            # React workbench frontend
├── reports/                        # 通用报告
├── review-analysis-reports/        # 评论分析报告
├── category-reports/               # 品类选品报告
├── keyword-reports/                # 关键词报告
├── product-research-reports/       # 深度选品报告
└── uploads/                        # 上传文件
```

## 使用方法

1. 打开 `https://amz-chat.alphalong.top/`。
2. 在 `系统配置` 中保存前端聊天专用 AI Provider API Key 和 Sorftime MCP Key；除非服务端显式打开 `WEB_CHAT_ALLOW_SERVER_CONFIG_FALLBACK`，Web 聊天不会使用服务器 `.env`、`.mcp.json` 或 `.codex/config.toml` 兜底。
3. 新建调研会话，输入 `/` 选择工作流，或点击工作流卡片把命令模板填入输入框。
4. 修改关键词、ASIN、站点等参数后发送，例如 `/review-analysis B000RHMWBQ US`。
5. 如果斜杆命令参数不正确，页面会直接提示正确用法，不会启动 Agent 或创建运行。
6. 工具调用会进入右侧运行时间线，不会作为 raw JSON 混进主会话。
7. 报告生成后在右侧 `报告与产物` 或左侧 `报告工作台` 打开调研产物包，查看主报告、看板、源数据和证据链。报告与系统配置都在主工作台内打开，关闭后聊天界面会保持当前状态。

旧的 `?report=` Markdown 直读链接已兼容到 `?workspace=reports&open=...`，不会再绕过报告工作台。`/api/reports` 仍保留为 legacy raw tree 接口；前端主入口使用 `/api/artifacts` 的产物包模型。

## 直接在项目目录使用 Codex

在 `/root/repos/alphalong-top/claudesdk-amazon-chat` 目录直接启动 Codex 时，也可以使用全部五个项目功能：

- `/amazon-analyse {ASIN} {site}`
- `/review-analysis {ASIN} {site}`
- `/keyword-research {ASIN} {site}`
- `/category-selection {category-or-nodeId} {site} --limit N`
- `/product-research "{keyword}" {site}`

这条本地路径读取 `AGENTS.md` 和 `.agents/skills/`，Sorftime MCP 可从 `SORFTIME_MCP_KEY`、`.mcp.json` 或 `.codex/config.toml` 获取。它是给项目内 Codex/CLI skill 备用工作流使用的，不等同于浏览器 Web 聊天的密钥来源。

## 注意事项

- Web 聊天默认必须先在 `系统配置` 保存 AI Provider API Key 和 Sorftime MCP Key；服务器 `.env`、`.mcp.json`、`.codex/config.toml` 默认只给本地 Codex/运维使用。只有设置 `WEB_CHAT_ALLOW_SERVER_CONFIG_FALLBACK=true` 后，Web chat 才会在前端配置缺失时使用后端配置兜底。
- Sorftime MCP 是 Amazon 数据来源；Web 聊天没有前端保存的 Sorftime key 时会提示配置，不会启动调研运行。
- 数据库中的密钥依赖 `APP_ENCRYPTION_KEY` 解密；更换该值会导致已保存密钥无法解密。
- `helium tank` 等压缩气体类产品存在危险品、运输、FBA 和 SDS 风险，调研结果不能替代合规审查。
- `npm install` 当前报告 2 个 critical audit 项；本次未自动执行 `npm audit fix`，避免引入行为变更。

## 参考

- Codex skills: `https://developers.openai.com/codex/skills.md`
- Codex AGENTS.md: `https://developers.openai.com/codex/guides/agents-md.md`
- Codex MCP: `https://developers.openai.com/codex/mcp.md`
- Codex SDK: `https://developers.openai.com/codex/sdk.md`
- Sorftime MCP: `https://www.sorftime.com/en-US/mcp`
