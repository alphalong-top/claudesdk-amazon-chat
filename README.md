# AmazonChat - AI 亚马逊卖家调研助手

AmazonChat 是一个聊天式 Amazon 选品和竞品调研工具。默认使用 **Codex** 作为 Agent 后端，同时保留 **Claude Agent SDK** 兼容模式。用户在网页里输入命令或自然语言，Agent 会调用 Amazon skills、Sorftime MCP 和本地 Python 脚本生成报告。

## 架构

```text
用户浏览器 (React + Tailwind)
    <-> WebSocket + REST API
Express Server (port 3005)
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
- **报告文件树**：网页左侧展示 `reports/`、`review-analysis-reports/`、`category-reports/`、`keyword-reports/`、`product-research-reports/`。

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
OPENAI_API_KEY=your-openai-api-key
CODEX_MODEL=gpt-5.4
OPENAI_BASE_URL=https://api.openai.com/v1
SORFTIME_MCP_KEY=your-sorftime-mcp-key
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

## 项目结构

```text
amazon-chat/
├── AGENTS.md                       # Codex 项目指令
├── .agents/skills/                 # Codex 主技能目录
├── .claude/skills/                 # Claude 兼容技能目录
├── .codex/config.example.toml      # Codex MCP 配置模板
├── server/
│   ├── index.ts                    # Express + WebSocket
│   ├── agent-client.ts             # provider facade
│   └── agents/                     # codex/claude backend adapters
├── src/                            # React 前端
├── reports/                        # 通用报告
├── review-analysis-reports/        # 评论分析报告
├── category-reports/               # 品类选品报告
├── keyword-reports/                # 关键词报告
├── product-research-reports/       # 深度选品报告
└── uploads/                        # 上传文件
```

## 使用方法

1. 打开 `https://amz-chat.alphalong.top/`。
2. 右上角显示“已连接”后输入命令。
3. 先用一个 ASIN 做验证，例如 `/review-analysis B000RHMWBQ US`。
4. 报告生成后在左侧文件树点击预览。
5. 如果报告未立即出现，点击左侧“刷新”。

## 注意事项

- 默认 Codex 后端需要 `OPENAI_API_KEY`，或服务器上的 Codex CLI 已完成登录认证。
- Sorftime MCP 是 Amazon 数据来源；没有 Sorftime key 时，Agent 可以回复但无法可靠拉取 Amazon 数据。
- `helium tank` 等压缩气体类产品存在危险品、运输、FBA 和 SDS 风险，调研结果不能替代合规审查。
- `npm install` 当前报告 2 个 critical audit 项；本次未自动执行 `npm audit fix`，避免引入行为变更。

## 参考

- Codex skills: `https://developers.openai.com/codex/skills.md`
- Codex AGENTS.md: `https://developers.openai.com/codex/guides/agents-md.md`
- Codex MCP: `https://developers.openai.com/codex/mcp.md`
- Codex SDK: `https://developers.openai.com/codex/sdk.md`
- Sorftime MCP: `https://www.sorftime.com/en-US/mcp`
