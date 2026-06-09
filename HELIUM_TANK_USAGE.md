# Helium Tank AmazonChat 使用手册

更新日期：2026-06-10

目标：让你在 AmazonChat 默认 Codex 后端下，围绕 Amazon US 的 `helium tank` 产品完成配置、竞品调研、评论分析、关键词调研、品类/选品分析。

## 1. 你需要先准备什么

AmazonChat 是聊天式 Agent，不是普通搜索框。它需要两类能力：

- **Codex / OpenAI key**：让 Agent 能理解任务、调用技能、写报告。
- **Sorftime MCP key**：让 Agent 能拉 Amazon 产品、评论、关键词、类目、趋势等数据。

### 1.1 Codex / OpenAI key

项目现在默认使用 Codex：

```env
AGENT_PROVIDER=codex
OPENAI_API_KEY=你的OpenAI_API_Key
CODEX_MODEL=gpt-5.4
PORT=3005
```

填在项目根目录 `.env`。如果服务器上的 Codex CLI 已经登录，也可以不填 `OPENAI_API_KEY`；但对这个 Web 服务来说，最明确的方式还是填 `OPENAI_API_KEY`。

如果你要临时切回旧 Claude/DeepSeek 路径：

```env
AGENT_PROVIDER=claude
ANTHROPIC_API_KEY=你的Claude或DeepSeek兼容Key
ANTHROPIC_BASE_URL=https://api.deepseek.com/anthropic
MODEL=deepseek-v4-flash
PORT=3005
```

### 1.2 Sorftime MCP key / TIKHUB_TOKEN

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
TIKHUB_TOKEN=你的Sorftime_MCP_key
```

启动脚本会自动生成：

- `.mcp.json`：现有 Python 脚本读取。
- `.codex/config.toml`：Codex MCP 配置读取。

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
curl -sS http://127.0.0.1:3005/api/health
```

健康检查里应看到：

- `env.provider` = `codex`
- `env.hasProviderKey` = `true`
- `env.hasSorftimeToken` 或 `env.hasMcpConfig` = `true`

## 2. 你个人需要做什么

最少只需要做这几件事：

1. 准备并填写 `OPENAI_API_KEY`。
2. 准备并填写 `TIKHUB_TOKEN`。
3. 重启服务。
4. 用主 ASIN `B000RHMWBQ` 跑第一轮评论和竞品分析。
5. 看报告后，再决定是否补更多 ASIN。

你不需要一开始就找很多竞争卖家或产品。先用下面这组 ASIN 跑通工具，确认 Sorftime 数据质量和报告是否有用。

## 3. Helium tank 的特殊风险

`helium tank` 通常是压缩气体罐，不能按普通轻小件理解。调研时必须关注：

- compressed gas / dangerous goods / hazmat
- ground shipping 限制
- SDS 或危险品资料
- FBA Dangerous Goods Program 可行性
- non-refillable / disposable / helium blend / pure helium 声明
- 空罐、漏气、浮空时间短、实际气球数量不达标、运输破损、退货困难

这个产品即使需求不错，也要先确认合规、供应链、仓储和物流。

## 4. 候选 ASIN

| 优先级 | ASIN | 线索 | 用途 |
|---|---|---|---|
| P0 | B000RHMWBQ | Balloon Time / Worthington 14.9 cu ft Jumbo Helium Tank | 主竞品，优先跑全套 |
| P0 | B09ZW8HX7G | 14.9 cu ft helium tank | 主竞品，适合评论分析 |
| P1 | B000TVFDO8 | Balloon Time Helium Tank Kit | 老款/变体参考 |
| P1 | B00VVV6IE4 | Balloon Time 347141 / 14.9 cu ft kit | UPC 关联 ASIN |
| P1 | B0DQ43WQ8M | Spozer 22L Helium Tank | 新品牌/新规格 |
| P2 | B07CGLKSBT | Balloon Time Jumbo 12 Helium Tank Blend Kit | 补充样本 |
| P2 | B00SVA1SP2 | Helium Tank Kit / 低评分线索 | 负面样本 |

你给的卖家：

- `A18CQWFB2G3OJL`
- `ADVXPCJFB2KD4`
- `A33JNPEBDLIX4W`

AmazonChat 不能直接输入 seller id 做全店分析。正确做法：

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

### 第一步：验证主竞品

```text
/review-analysis B000RHMWBQ US
请重点统计：空罐/气不足、漏气、实际填充数量不达标、浮空时间短、包装运输损坏、退换货困难、使用说明不清。
```

```text
/amazon-analyse B000RHMWBQ US
请重点分析：容量/可填充气球数量、浮空时间、是否含气球和丝带、一次性/不可 refill、运输限制、差评痛点、Listing 信任表达。
```

如果 Sorftime 查不到，换：

```text
/review-analysis B09ZW8HX7G US
```

### 第二步：补一个新品牌样本

```text
/review-analysis B0DQ43WQ8M US
请把差评按“容量虚标、纯度/浮力、喷嘴/阀门、包装运输、客服退货、说明书”分类。
```

```text
/amazon-analyse B0DQ43WQ8M US
请判断 22L/up to 100 balloons 这种定位是否可信，以及是否存在容量虚标和运输风险。
```

### 第三步：关键词调研

```text
/keyword-research B000RHMWBQ US
产品信息：disposable helium tank for balloons, 14.9 cu ft, party helium kit, includes balloons and ribbon, non-refillable.
不做：electric balloon air pump, balloon arch kit only, empty cylinder, industrial gas cylinder, helium refill service.
```

### 第四步：品类/选品判断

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

### 第五步：深度选品决策

```text
/product-research "helium tank for balloons" US
选品场景：判断是否值得做 Amazon US 家用派对一次性 helium tank。
约束：重点关注危险品合规、ground shipping、FBA/FBM可行性、退货风险、容量虚标风险、供应链门槛、客诉高发点。
价格带：优先研究 $30-80。
竞品参考 ASIN：B000RHMWBQ, B09ZW8HX7G, B000TVFDO8, B00VVV6IE4, B0DQ43WQ8M。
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

- Sorftime MCP：`https://www.sorftime.com/en-US/mcp`
- Sorftime Claude Desktop 配置：`https://www.sorftime.com/mcp/ClaudeDesktop`
- Amazon ASIN 说明：`https://sell.amazon.com/blog/what-is-an-asin`
- Amazon 危险品/Hazmat：`https://sell.amazon.com/zh/blog/amazon-hazmat-dangerous-goods`
- Party City Balloon Time Jumbo Helium Tank 页面：`https://www.partycity.com/large-helium-tank-14.9cu-ft-633298.html`
- Walmart Balloon Time Jumbo Helium Tank 页面：`https://www.walmart.com/ip/43349988`
