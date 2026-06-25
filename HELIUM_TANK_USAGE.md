# Helium Tank AmazonChat 使用手册

更新日期：2026-06-24

目标：让你在 AmazonChat 默认 Codex 后端下，围绕 Amazon US 的 `helium tank` 产品完成配置、竞品调研、评论分析、关键词调研、品类/选品分析。

当前状态：这份文档仍适用，但已按当前部署更新。当前服务应使用 Codex 默认后端、OpenAI 兼容中转站、`SORFTIME_MCP_KEY`，并通过 `/api/health` 看到 `hasProviderKey=true`、`hasSorftimeMcpKey=true`、`hasMcpConfig=true`、`hasCodexConfig=true`。

## 1. 你需要先准备什么

AmazonChat 是聊天式 Agent，不是普通搜索框。它需要两类能力：

- **Codex / OpenAI key**：让 Agent 能理解任务、调用技能、写报告。
- **Sorftime MCP key**：让 Agent 能拉 Amazon 产品、评论、关键词、类目、趋势等数据。

### 1.1 Codex / OpenAI key

项目现在默认使用 Codex：

```env
AGENT_PROVIDER=codex
OPENAI_API_KEY=你的OpenAI或中转站Key
OPENAI_BASE_URL=https://你的中转站/v1
CODEX_MODEL=gpt-5.5
PORT=3005
```

填在项目根目录 `.env`。如果不用中转站，可以删除 `OPENAI_BASE_URL` 或填官方地址 `https://api.openai.com/v1`。这个 Web 服务的健康检查按 `OPENAI_API_KEY` 判断 Codex 认证状态，所以建议明确填写 `OPENAI_API_KEY`，不要只依赖本机 Codex CLI 登录态。

如果你要临时切回旧 Claude/DeepSeek 路径：

```env
AGENT_PROVIDER=claude
ANTHROPIC_API_KEY=你的Claude或DeepSeek兼容Key
ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic
MODEL=deepseek-v4-flash
PORT=3005
```

### 1.2 Sorftime MCP key / SORFTIME_MCP_KEY

获取步骤：

1. 打开 `https://www.sorftime.com/en-US/mcp`。
2. 注册或登录 Sorftime。
3. 激活或购买 MCP 服务。
4. 复制 MCP URL 或 key。URL 形如：

```text
https://mcp.sorftime.com?key=你的key
```

项目里填：

```env
SORFTIME_MCP_KEY=你的Sorftime_MCP_key
```

启动脚本会自动生成：

- `.mcp.json`：现有 Python 脚本读取。
- `.codex/config.toml`：Codex MCP 配置读取。

当前配置统一使用 `SORFTIME_MCP_KEY`。

手动 `.mcp.json` 也可以这样写：

```json
{
  "mcpServers": {
    "sorftime": {
      "url": "https://mcp.sorftime.com?key=你的Sorftime_MCP_key"
    }
  }
}
```

配置后重启：

```bash
systemctl restart amz-chat
curl --http1.1 -sS http://127.0.0.1:3005/api/health
```

健康检查里应看到：

- `env.provider` = `codex`
- `env.hasProviderKey` = `true`
- `env.hasSorftimeMcpKey` = `true`
- `env.hasMcpConfig` = `true`
- `env.hasCodexConfig` = `true`

## 2. 你个人需要做什么

首次配置只需要做这几件事：

1. 准备并填写 `OPENAI_API_KEY`。
2. 如果走中转站，填写 `OPENAI_BASE_URL`。
3. 准备并填写 `SORFTIME_MCP_KEY`。
4. 重启服务。
5. 健康检查确认 Codex 和 Sorftime 都为 `true`。

你现在已经填好 `.env` 并通过健康检查后，日常使用只需要：

1. 打开网页。
2. 如果不知道该搜什么，先用自然语言让智能体帮你定义英文搜索词、类目入口和排除词。
3. 再让智能体用 `/product-research` 或 `/category-selection` 自动发现候选 ASIN。
4. 从智能体推荐的候选里挑 3-5 个跑评论分析和竞品分析。
5. 看报告后，再决定是否补更多 ASIN 或卖家样本。

你不需要一开始就知道准确关键词、ASIN、竞争卖家或产品。下面这组 ASIN 是人工补充的起步样本；更完整的关键词和候选池应优先交给智能体通过 Sorftime 数据自动发现。

## 3. Helium tank 的特殊风险

`helium tank` 通常是压缩气体罐，不能按普通轻小件理解。调研时必须关注：

- compressed gas / dangerous goods / hazmat
- ground shipping 限制
- SDS 或危险品资料
- FBA Dangerous Goods Program 可行性
- non-refillable / disposable / helium blend / pure helium 声明
- 评论/VOC 中需要验证的潜在痛点：空罐、漏气、浮空时间短、实际气球数量不达标、运输破损、退货困难

这个产品即使需求不错，也要先确认合规、供应链、仓储和物流。

## 4. 候选 ASIN

Amazon 商品状态变化很快。下面是当前可用于启动调研的候选池，不是最终事实表。正式判断以 Amazon 实时页面和 Sorftime 跑出的报告为准。

| 优先级 | ASIN | 线索 | 用途 |
|---|---|---|---|
| P0 | B07DDN75CS | 头部产品，月均销量参考较高 | 优先跑评论/竞品分析，作为市场痛点基准 |
| P0 | B0H2LND75D | 头部产品，月均销量参考较高 | 优先跑竞品分析，补头部样本 |
| P0 | B09RBHFY9W | 头部产品，月均销量参考较高 | 优先跑评论分析，补头部 VOC |
| P0 | B0C4F4YW8X | 头部产品，月均销量参考较高 | 价格/容量/套装表达对照 |
| P0 | B0GVTRJQ62 | 头部产品，月均销量参考较高 | 头部竞品补充样本 |
| P1 | B0GBZH1G8S | 你确认的同款主样本 | 当前目标/相似款分析对象，跑评论/竞品/关键词 |
| P1 | B09ZW8HX7G | 大罐样本 | 大罐对照样本，适合看高容量定位和差评 |
| P1 | B0GBZM6SPH | B0GBZH1G8S 的变体小瓶 | 同款变体对照，适合看容量/规格差异 |
| P1 | B0H1LRPQK4 | 差不多同款 | 补充同款竞品样本 |
| P1 | B0FN4N9BB4 | 小瓶样本 | 小瓶市场/低容量定位参考 |
| P1 | B00VVV6IE4 | Balloon Time 14.9 cu ft helium tank | 品牌基准样本，适合做竞品分析 |
| P2 | B000RHMWBQ | Balloon Time 旧线索 | 备用，先让 Sorftime 或 Amazon 页面确认是否仍可查 |
| P2 | B000TVFDO8 | Balloon Time Helium Tank Kit 旧线索 | 老款/变体参考，查得到再用 |
| P2 | B07CGLKSBT | Balloon Time Jumbo 12 旧线索 | 补充样本，查得到再用 |
| P2 | B00SVA1SP2 | Helium Tank Kit 旧线索 | 低评分/负面样本，查得到再用 |

你给的卖家：

- `A18CQWFB2G3OJL`
- `ADVXPCJFB2KD4`
- `A33JNPEBDLIX4W`

AmazonChat 目前没有卖家级一键分析命令。正确做法是先把 seller id 转成可分析的 ASIN 列表：

1. 打开卖家页。
2. 找 helium tank 相关商品。
3. 点进详情页。
4. 从 `/dp/ASIN` 复制 ASIN。
5. 把 ASIN 输入下面的命令。

## 5. 推荐执行顺序

打开：

```text
https://amz-chat.alphalong.top/
```

等右上角显示“已连接”。

### 第零步：不知道搜什么时，先让智能体定义入口

如果你只有一个模糊想法，不知道英文关键词、类目名、搜索词或 ASIN，从这里开始。不要先跑报告，先让智能体把调研入口定清楚。

```text
我想研究 Amazon US 上“给派对气球充氦气的家用氦气罐/一次性氦气罐”这个产品，但我不确定应该搜索什么英文关键词、类目或 ASIN。

请先不要调用报告生成，也不要直接下最终结论。
请帮我完成调研入口设计：
1. 把这个产品转成 Amazon US 买家会使用的英文搜索词，分成核心词、长尾词、规格词、场景词、品牌/竞品词。
2. 判断最可能对应的 Amazon 类目或类目搜索入口。
3. 列出明显不相关、后续应该排除的词，比如打气泵、空钢瓶、工业气瓶、租赁服务等。
4. 推荐最适合启动 Sorftime 调研的 3 个关键词，并说明推荐顺序。
5. 给我下一步应该直接复制到网页里的命令。
```

这一步的目标是让智能体先把“搜什么”讲清楚。拿到它推荐的 3 个关键词后，再进入下面的 ASIN 自动发现。

### 第一步：让智能体自动找候选 ASIN

这是起步首要功能。你不需要先手动找齐竞品，先让智能体从 Sorftime 的类目、关键词、Top100 和潜力产品数据里筛一轮。

```text
/product-research "helium tank for balloons" US
请先不要做最终选品结论。
第一阶段只做竞品发现和 ASIN 筛选：
1. 从 Sorftime 的类目、关键词、Top100、潜力产品数据里找 helium tank 相关 ASIN。
2. 输出 20 个候选 ASIN。
3. 按以下类型分组：
   - 头部高销量产品
   - 和 B0GBZH1G8S 接近的同款/相似款
   - 大罐样本
   - 小瓶样本
   - 品牌基准样本
   - 不相关或应排除样本
4. 每个 ASIN 给出：标题、品牌、价格、月销量、评论数、评分、为什么值得分析。
5. 最后推荐下一步最应该跑 /review-analysis 和 /amazon-analyse 的 5 个 ASIN。
```

如果你只想快速拿 Top 产品列表，也可以先跑：

```text
/category-selection "helium tank for balloons" US --limit 50
请重点输出 Top 产品 ASIN、品牌、价格、月销量、评论数、评分，并标出最值得深入分析的 10 个 ASIN。
```

### 第二步：先看头部产品

```text
/review-analysis B07DDN75CS US
请开放式归纳评论中的主要问题、退货原因、用户不满意点和高频正面反馈，不要预设痛点分类。
```

```text
/amazon-analyse B07DDN75CS US
请重点分析：容量/可填充气球数量、浮空时间、是否含气球和丝带、一次性/不可 refill、运输限制、差评痛点、Listing 信任表达。
```

继续补两个头部样本：

```text
/amazon-analyse B0H2LND75D US
请和 B07DDN75CS 对比：容量表达、套装内容、价格带、评论痛点和 Listing 信任表达有哪些不同。
```

```text
/review-analysis B09RBHFY9W US
请开放式归纳评论痛点，并和 B07DDN75CS 的痛点做对照。
```

### 第三步：验证你的目标/相似款样本

```text
/review-analysis B0GBZH1G8S US
请开放式归纳评论中的主要问题、退货原因、用户不满意点和高频正面反馈，不要预设痛点分类。
```

```text
/amazon-analyse B0GBZH1G8S US
请和头部样本 B07DDN75CS、B0H2LND75D、B09RBHFY9W 对比：容量表达、套装内容、价格带、评论痛点、Listing 信任表达和差异化空间。
```

### 第四步：补同款变体、大罐和小瓶样本

```text
/amazon-analyse B0GBZM6SPH US
请和主样本 B0GBZH1G8S 对比：容量/规格、套装内容、价格带、评论痛点、适用场景是否不同。
```

```text
/review-analysis B09ZW8HX7G US
请开放式归纳大罐样本的主要差评原因，不要预设痛点分类。
```

```text
/amazon-analyse B0FN4N9BB4 US
请分析小瓶定位和主样本/大罐样本的差异：目标用户、价格带、容量表达、套装内容、差评痛点。
```

### 第五步：补品牌基准样本

```text
/amazon-analyse B00VVV6IE4 US
请把 Balloon Time 作为品牌基准，重点分析容量表达、套装内容、使用场景、信任背书、危险品/运输提示和差评痛点。
```

```text
/amazon-analyse B0H1LRPQK4 US
请和主样本 B0GBZH1G8S 对比，判断它是否属于直接竞品，以及差异点在哪里。
```

### 第六步：关键词调研

```text
/keyword-research B0GBZH1G8S US
产品信息：disposable helium tank for balloons, 14.9 cu ft, party helium kit, includes balloons and ribbon, non-refillable.
不做：electric balloon air pump, balloon arch kit only, empty cylinder, industrial gas cylinder, helium refill service.
```

如果你想让关键词更贴近头部流量，也可以补跑：

```text
/keyword-research B07DDN75CS US
请输出和 B0GBZH1G8S 关键词结果相比，哪些词更像头部流量词，哪些词更像低转化或不相关词。
```

### 第七步：品类/选品判断

```text
/category-selection "helium tank for balloons" US --limit 20
```

如果类目搜索不准：

```text
/category-selection "Party Balloons" US --limit 20
```

```text
/category-selection "Party Supplies Balloons" US --limit 20
```

### 第八步：深度选品决策

```text
/product-research "helium tank for balloons" US
选品场景：判断是否值得做 Amazon US 家用派对一次性 helium tank。
约束：重点关注危险品合规、ground shipping、FBA/FBM可行性、退货风险、容量虚标风险、供应链门槛、客诉高发点。
价格带：优先研究 $30-80。
头部参考 ASIN：B07DDN75CS, B0H2LND75D, B09RBHFY9W, B0C4F4YW8X, B0GVTRJQ62。
目标/相似款 ASIN：B0GBZH1G8S, B09ZW8HX7G, B0GBZM6SPH, B0H1LRPQK4, B0FN4N9BB4, B00VVV6IE4。
参考卖家：A18CQWFB2G3OJL, ADVXPCJFB2KD4, A33JNPEBDLIX4W。
```

## 6. 关键词池

核心词：

- helium tank
- helium tank for balloons
- helium tanks for balloons
- helium balloon tank
- balloon helium tank
- helium tank kit
- disposable helium tank
- portable helium tank
- helium gas tank for balloons
- helium canister for balloons

规格词：

- 14.9 cu ft helium tank
- 13.4 cu ft helium tank
- 22L helium tank
- jumbo helium tank
- mini helium tank
- helium tank with balloons
- helium tank with ribbon
- helium tank up to 50 balloons
- helium tank up to 100 balloons

场景词：

- helium tank for birthday party
- helium tank for wedding
- helium tank for baby shower
- helium tank for graduation
- helium tank for party decorations
- helium tank for balloon arch
- helium tank for foil balloons
- helium tank for latex balloons

品牌/竞品词：

- Balloon Time
- Worthington
- Spozer
- Blue Ribbon
- Party City helium tank
- Walmart helium tank
- Dollar Tree helium balloons

广告否定词候选：

- electric balloon pump
- balloon air pump
- balloon arch kit
- balloons only
- helium refill
- refillable helium tank
- empty tank
- oxygen tank
- propane tank
- co2 tank
- welding gas
- industrial helium cylinder
- helium rental
- party city coupon
- free helium

否定词不要一次性全加广告，先看 `/keyword-research` 输出的相关性和搜索量。

## 7. 报告在哪里看

网页左侧会展示这些目录：

- `reports/`
- `review-analysis-reports/`
- `category-reports/`
- `keyword-reports/`
- `product-research-reports/`

如果报告生成后没出现，点击左侧“刷新”。

## 8. 资料来源

- Amazon 候选 ASIN 页面：`https://www.amazon.com/dp/B07DDN75CS`
- Amazon 候选 ASIN 页面：`https://www.amazon.com/dp/B0H2LND75D`
- Amazon 候选 ASIN 页面：`https://www.amazon.com/dp/B09RBHFY9W`
- Amazon 候选 ASIN 页面：`https://www.amazon.com/dp/B0C4F4YW8X`
- Amazon 候选 ASIN 页面：`https://www.amazon.com/dp/B0GVTRJQ62`
- Amazon 候选 ASIN 页面：`https://www.amazon.com/dp/B0GBZH1G8S`
- Amazon 候选 ASIN 页面：`https://www.amazon.com/dp/B09ZW8HX7G`
- Amazon 候选 ASIN 页面：`https://www.amazon.com/dp/B0GBZM6SPH`
- Amazon 候选 ASIN 页面：`https://www.amazon.com/dp/B0H1LRPQK4`
- Amazon 候选 ASIN 页面：`https://www.amazon.com/dp/B0FN4N9BB4`
- Amazon 候选 ASIN 页面：`https://www.amazon.com/dp/B00VVV6IE4`
- Sorftime MCP：`https://www.sorftime.com/en-US/mcp`
- Sorftime Claude Desktop 配置：`https://www.sorftime.com/mcp/ClaudeDesktop`
- Amazon ASIN 说明：`https://sell.amazon.com/blog/what-is-an-asin`
- Amazon 危险品/Hazmat：`https://sell.amazon.com/zh/blog/amazon-hazmat-dangerous-goods`
- Party City Balloon Time Jumbo Helium Tank 页面：`https://www.partycity.com/large-helium-tank-14.9cu-ft-633298.html`
- Walmart Balloon Time Jumbo Helium Tank 页面：`https://www.walmart.com/ip/43349988`
