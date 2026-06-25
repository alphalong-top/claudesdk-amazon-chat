---
name: sorftime-cli
description: >
  通过 sorftime-cli 调用 Sorftime 跨境电商全量数据接口（Amazon 47 + Shopee 13 + Walmart 14 + 1688 1 + Temu 9 + TikTok 14 = 98 个 endpoint）。
  当用户或智能体需要：写脚本批量查询 ASIN/类目/关键词/Best Seller/跟卖/子体销量/产品评论，
  自定义编排多个接口完成灵活工作流（如批量采集 → 交叉分析 → 定时监控），
  或者任意 endpoint/任意 domain/任意参数组合时，
  **必须**使用本技能。
  触发词：sorftime api、sorftime cli、调用 sorftime、批量查 ASIN、批量类目数据、
  sorftime endpoint、自定义 sorftime 工作流、写 sorftime 脚本、sorftime 接口手册、
  amazon 接口、shopee 接口、walmart 接口、1688 接口、temu 接口、tiktok 接口、采购成本分析、sorftime 批量获取、监控注册、跟卖预警脚本、
  子体销量、关键词监控部署、Best Seller 榜单抓取、类目趋势分析脚本、
  跨平台对比（Amazon+Shopee+Walmart+TikTok）、批量跑策略、全量扫类目、把这些ASIN全查一遍、
  监控起来、每天拉数据、跨平台价差、轻小件批量、低评分批量查、FBM转FBA批量、
  达人分析、视频标签分析、TikTok 带货数据。
---

# Sorftime CLI 技能

> 基于 npm 包 `sorftime-cli@0.1.1`（统一入口 `sorftime api <Endpoint> '<json>'`），覆盖 Sorftime 全量 98 个数据接口。

---

## CLI 速查（60 秒上手）

```bash
# 1. 安装
npm install -g sorftime-cli

# 2. 配置 profile（token 在 Sorftime 专业版后台获取）
sorftime add myprofile

# 3. 调用接口
sorftime api ProductRequest '{"asinList":["B08N5WRWNW"]}' --domain 1 --profile myprofile

# 4. 常用命令
sorftime list        # 查看所有 profile
sorftime use myprofile   # 切换默认 profile
sorftime whoami      # 查看当前 profile
```

> **字段命名警告**：Sorftime API 字段名不规范（非英语母语开发者），常见陷阱：
> - "price" → 实际字段是 `SalesPrice`
> - "monthly sales" → 实际字段是 `ListingSalesVolumeOfMonth`
> - "reviews" → 实际字段是 `Ratings`
> - "seller" → 实际字段是 `BuyboxSeller`
>
> **Agent 遇到字段找不到时，不要下结论"接口不通"！** 先用 `sf-field-find.py` 查实际字段，再查 `resources/_field_aliases.md` 别名表。三步排查流程见 [_common.md §12.8](resources/_common.md)。

---

## Sorftime CLI 实战模板

> 完整实战模板见 [`resources/use-cases.md`](resources/use-cases.md)。

### 一、基础篇
- **账户与配额管理** — CoinQuery / RequestStreamMonth / CoinStream
- **核心方法基础调用** — ProductRequest / CategoryRequest / ProductSearch / AsinSalesVolume / KeywordRequest
- **自然语言搜索** — 不知道 nodeId/ASIN 时先用名称模糊搜索
- **批量执行** — sf-batch.py / 纯 CLI 循环 / 分页遍历

### 二、选品篇
- **新品高潜产品** — 新品 + 有一定销量 + 星级高 + 评论少
- **热卖潜力爆品** — 销量高但评分低，市场突破口
- **旺季热卖** — 指定旺季月份筛选
- **价高竞争小潜力爆款** — 月销高 + 评分低 + 价格高
- **自发货热卖** — FBM 自发货也能卖得好

### 三、运营篇
- **找竞品** — ProductSearchFromName → Top 20 → ProductRequest 批量
- **竞品关键词反查** — ASINRequestKeywordv2 → 共性词统计
- **通过类目挖掘关键词** — CategorySearchFromName → CategoryRequestKeyword
- **核心词延伸长尾词 + CPC 分析** — KeywordExtends → KeywordRequest
- **追踪曝光排名变化** — ASINKeywordRanking
- **关键词竞争格局分析** — KeywordSearchResults → 前排产品分析
- **构建关键词词库** — FavoriteKeyword 系列
- **Listing 打造** — 竞品特征 → 差评痛点 → 标题/五点/图片
- **完整关键词研究链路** — 3.1-3.7 串联

### 四、调研篇
- **产品调研** — 竞品全量信息 / 批量对比 / 跨平台对比 / Walmart 专项
- **市场调研** — 类目 Best Seller 分析 / CategoryTrend 趋势 / 历史对比
- **关键词广告投放调研** — 搜索量 CPC / 长尾挖掘 / 竞争分析 / 竞品反查 / 热词榜单

---

## 渐进式探索路径

### Level 0: 我什么都不会（5 分钟）
→ 阅读 [README.md](README.md) 快速入门
→ `sorftime api CategoryTree --domain 1`
→ 验证：`sorftime whoami` 显示 profile 和余额

### Level 1: 我要查单个数据
→ 用 [快捷命令映射](#快捷命令映射语义化封装) 中的日常查询
→ `sf-api.py ProductRequest '{"asin":"B0CVM8TXHP"}' --domain 1`
→ 下一步：试 KeywordRequest、CategoryRequest、AsinSalesVolume

### Level 2: 我要批量跑
→ 用 `sf-batch.py` + checkpoint/resume
→ `sf-batch.py ProductRequest --input-file asins.txt --param-field asin --domain 1`
→ 结果在 `./sf-batch-output/session_<id>/`，含 session.json 审计日志

### Level 3: 我要自动化
→ 用配方工具：`sf-pick.py` / `sf-monitor.py` / `sf-trend.py`
→ `sf-pick.py --node-id 3743561 --domain 1 --top 5`
→ 完整端到端：类目 → ASIN → 详情 → 关键词

### Level 4: 我要可靠性
→ checkpoint/resume（`--resume`）、session audit（`session.json`）、故障排查（[_common.md §12](resources/_common.md)）
→ 批量中断不浪费配额，字段找不到不误判"接口不通"

### Level 5: 我要生产部署
→ 跨平台工作流（`workflow-cross-platform.sh`）+ 监控定时拉取
→ Python 脚本可扩展 `_sf_lib.py` 自定义

---

## 环境前置要求

| 依赖 | 必要性 | 说明 |
|------|--------|------|
| **Node.js + npm** | **必需** | `sorftime-cli` 本体是 npm 包，所有操作的基础 |
| **Python 3** | **可选** | `scripts/` 目录下的辅助工具（sf-api.py 等）需要；**没有 Python 也能用本技能全部功能**，只是部分批量/格式化操作需要手写更多命令 |
| **jq** | **可选** | 如果不装 Python，用纯 CLI 处理 JSON 输出时建议安装 |
| **Bash / WSL** | **可选** | `scripts/templates/*.sh` 工作流模板是 bash 脚本，Windows 用户需要 Git Bash 或 WSL |

**环境自检（首次使用）**：

```bash
# 检查 Node / npm（必须，全平台）
node --version && npm --version

# 检查 Python（可选，有则体验更好）
python3 --version || echo "⚠️ Python 3 未安装，scripts/ 工具不可用，但 CLI 原生命令不受影响"
# 安装方式：
#   macOS: brew install python3
#   Windows: https://python.org/downloads 或 Microsoft Store
#   Linux: sudo apt install python3

# 检查 jq（可选，纯 CLI 方案用）
jq --version || echo "⚠️ jq 未安装，纯 CLI JSON 处理受限"
# 安装方式：
#   macOS: brew install jq
#   Windows: https://jqlang.github.io/jq/download/
#   Linux: sudo apt install jq
```

**Windows 用户特别说明**：
- `sorftime api` 原生命令在 Windows PowerShell / CMD 中**完全可用**，不受任何限制。
- `scripts/*.py` 需要 Python 3 环境（Windows 默认不带）。
- `scripts/templates/*.sh` 是 bash 脚本，Windows 下需要 **Git Bash**（随 Git for Windows 安装）或 **WSL**。
- 如果不装 Python/Git Bash，直接用 PowerShell 执行 `sorftime api ...` 即可，所有 endpoint 都支持。

---

## Resources 目录索引（按需加载）

> 所有 resources 文件头部均指向 `_common.md` 获取 CLI 模板、Domain 表、错误码。本索引只列接口清单与跳转。

### 公共参考

| 文件 | 内容 |
|------|------|
| [`_common.md`](resources/_common.md) | Amazon/Shopee/Walmart/Temu/TikTok/1688 Domain 表、完整错误码（按平台区分）、通用返回结构、CLI 调用模板、限流与并发约束 |
| [`_field_aliases.md`](resources/_field_aliases.md) | 字段别名映射表 |
| [`account.md`](resources/account.md) | 跨平台通用账户管理（3 接口）：CoinQuery、CoinStream、RequestStreamMonth |
| [`use-cases.md`](resources/use-cases.md) | Sorftime CLI 实战模板 |

### Amazon（47 个 endpoint）

| 文件 | 接口数 | 接口清单 |
|------|--------|---------|
| [`amazon-category.md`](resources/amazon-category.md) | 5 | CategoryTree、CategoryRequest、CategoryProducts、CategoryTrend、CategorySearchFromName |
| [`amazon-product.md`](resources/amazon-product.md) | 11 | ProductRequest、ProductSearch、AsinSalesVolume、ProductVariationHistory、ProductReviewsCollection、ProductReviewsCollectionStatusQuery、ProductReviewsQuery、ProductSearchFromName、ASINSubscription、ASINSubscriptionQuery、ASINSubscriptionCollection |
| [`amazon-product-realtime.md`](resources/amazon-product-realtime.md) | 5 | ProductRealtimeRequest、ProductRealtimeRequestStatusQuery、SimilarProductRealtimeRequest、SimilarProductRealtimeRequestStatusQuery、SimilarProductRealtimeRequestCollection |
| [`amazon-keyword.md`](resources/amazon-keyword.md) | 12 | KeywordQuery、KeywordRequest、KeywordSearchResults、KeywordSearchResultTrend、KeywordExtends、CategoryRequestKeyword、ASINRequestKeywordv2、KeywordProductRanking、ASINKeywordRanking、FavoriteKeyword、ChangeFavoriteKeyword、GetFavoriteKeyword |
| [`amazon-monitoring.md`](resources/amazon-monitoring.md) | — | 监控通用规则：period 表达式、积分消耗、站点矩阵、任务状态流转。**接口详情跳转到 3 个子文件。** |
| [`amazon-monitoring-keyword.md`](resources/amazon-monitoring-keyword.md) | 5 | KeywordBatchSubscription、KeywordTasks、KeywordBatchTaskUpdate、KeywordBatchScheduleList、KeywordBatchScheduleDetail |
| [`amazon-monitoring-bestseller.md`](resources/amazon-monitoring-bestseller.md) | 4 | BestSellerListSubscription、BestSellerListTask、BestSellerListDelete、BestSellerListDataCollect |
| [`amazon-monitoring-seller.md`](resources/amazon-monitoring-seller.md) | 5 | ProductSellerSubscription、ProductSellerTasks、ProductSellerTaskUpdate、ProductSellerTaskScheduleList、ProductSellerTaskScheduleDetail |
| [`amazon-recipes.md`](resources/amazon-recipes.md) | — | **多接口编排配方**：选品流程、竞品深挖、监控部署、趋势追踪、跨平台对比。核心编排场景。 |
| [`amazon-data-types.md`](resources/amazon-data-types.md) | — | Amazon 数据类型定义 |

### Shopee（13 个 endpoint）

| 文件 | 接口数 | 接口清单 |
|------|--------|---------|
| [`shopee-api.md`](resources/shopee-api.md) | 13 | CategoryTree、CategorySearchFromName、CategoryRequest、CategoryTrend、ProductRequest、ProductSearchFromName、ProductTrend、ProductSearch、ShopRequest、KeywordQuery、KeywordSearch、KeywordRelationResults、FavoriteKeyword、ChangeFavoriteKeyword、GetFavoriteKeyword |
| [`shopee-data-types.md`](resources/shopee-data-types.md) | — | Shopee 数据类型定义 |

### Walmart（14 个 endpoint）

| 文件 | 接口数 | 接口清单 |
|------|--------|---------|
| [`walmart-api.md`](resources/walmart-api.md) | 5 | CategoryTree、CategoryRequest、ProductRequest、ProductTrendRequest、ProductSalesVolume |
| [`walmart-keyword.md`](resources/walmart-keyword.md) | 9 | KeywordQuery、KeywordSearchFromName、KeywordSearchResults、KeywordRequest、ProductRequestKeyword、KeywordExtends、FavoriteKeyword、ChangeFavoriteKeyword、GetFavoriteKeyword |
| [`walmart-data-types.md`](resources/walmart-data-types.md) | — | Walmart 数据类型定义 |

### 1688（1 个 endpoint）

| 文件 | 接口数 | 接口清单 |
|------|--------|---------|
| [`1688-api.md`](resources/1688-api.md) | 1 | ProductSearchFromName |

### Temu（9 个 endpoint）

| 文件 | 接口数 | 接口清单 |
|------|--------|---------|
| [`temu-api.md`](resources/temu-api.md) | 9 | CategoryTree、CategoryRequest、CategorySearchFromName、CategorySearch、ProductRequest、ProductSearchFromName、ProductTrendRequest、ProductSearch、ShopRequest |
| [`temu-data-types.md`](resources/temu-data-types.md) | — | Temu 数据类型定义 |

### TikTok（14 个 endpoint）

| 文件 | 接口数 | 接口清单 |
|------|--------|---------|
| [`tiktok-api.md`](resources/tiktok-api.md) | 14 | CategoryTree、CategoryRequest、CategorySearchFromName、CategorySearch、CategoryTrend、ProductRequest、ProductSearchFromName、ProductTrendRequest、ProductSearch、ShopSearch、ShopRequest、AuthorRequest、VideoRequest、VideoTagSearch |
| [`tiktok-data-types.md`](resources/tiktok-data-types.md) | — | TikTok 数据类型定义 |

> **US 独有**：AuthorRequest、VideoRequest、VideoTagSearch 仅限美国站（domain=301）。


---

## Bundled Scripts（减少 boilerplate）

本技能自带 `scripts/` 目录，提供 **11 个核心工具** 和 **10 个可执行工作流模板**。当智能体/用户需要写脚本时，**优先使用这些工具，不要从零写 shell 循环和 jq 提取**。

> **双轨设计**：`scripts/` 下的工具是**可选增强**，不是硬性依赖。没有 Python 的用户完全可以只用 `sorftime api` 原生命令 + `jq` 完成所有操作。下方每个工具都给出了「有 Python」和「无 Python」两种路径。

### 核心工具（`scripts/`）

| 脚本 | 解决什么痛点 | Python 用法（推荐） | 无 Python 替代（CLI + jq） |
|------|-------------|---------------------|---------------------------|
| [`sf-api.py`](scripts/sf-api.py) | CLI 输出带前缀行，不是纯 JSON | `python3 scripts/sf-api.py ProductRequest '{"asin":"B0X"}' --domain 1` | `sorftime api ProductRequest '{"asin":"B0X"}' --domain 1 \| grep -v "^info:" \| jq .` |
| [`sf-batch.py`](scripts/sf-batch.py) | 批量查询的 for 循环 + sleep 反复写 | `python3 scripts/sf-batch.py AsinSalesVolume --input-file asins.txt --param-field asin --domain 1` | 手写 bash `while read` 循环（见下方批量操作速查中的纯 CLI 示例） |
| [`sf-decode.py`](scripts/sf-decode.py) | Shopee/Walmart 多个接口返回 gzip+base64 | `python3 scripts/sf-api.py CategoryTree '{"nodeId":"0"}' --domain 201 \| python3 scripts/sf-decode.py` | `sorftime api CategoryTree '{"nodeId":"0"}' --domain 201 \| python3 scripts/sf-decode.py`（decode 仍需 Python，或用 `base64 -d \| gunzip`） |
| [`sf-extract.py`](scripts/sf-extract.py) | 字段路径反复查文档、jq 语法记不住 | `python3 scripts/sf-api.py CategoryRequest '{"nodeId":"3743561"}' --domain 1 \| python3 scripts/sf-extract.py --asins --top 10` | `sorftime api CategoryRequest ... \| grep -v "^info:" \| jq '.data.list[0].asinList[]'` |
| [`sf-check.py`](scripts/sf-check.py) | 不确定接口是否可用、配额够不够 | `python3 scripts/sf-check.py endpoint ProductTrend` | 直接调用一次 `sorftime api ProductTrend '{...}' --domain 1` 看返回码 |
| [`sf-watch.py`](scripts/sf-watch.py) | 异步任务状态轮询（如实时采集、评论采集） | `python3 scripts/sf-watch.py ProductRealtimeRequestStatusQuery '{"queryDate":"2026-04-01"}' --domain 1 --interval 5` | 手写 `while` 循环 `sleep 5` + `sorftime api` |
| [`sf-pick.py`](scripts/sf-pick.py) | 选品配方：类目 → Top N ASIN → 详情 → 关键词反查 | `python3 scripts/sf-pick.py --node-id 3743561 --domain 1 --top 5` | 参照 `workflow-pick-product.sh` 模板，纯 bash 实现 |
| [`sf-monitor.py`](scripts/sf-monitor.py) | 监控部署：注册关键词监控 → 查询任务列表 | `python3 scripts/sf-monitor.py --keywords "word1,word2" --domain 1` | 分步执行 `sorftime api KeywordBatchSubscription` → `sorftime api KeywordTasks` |
| [`sf-trend.py`](scripts/sf-trend.py) | 趋势追踪：批量拉取多个 trendIndex 并合并（支持缓存跳过） | `python3 scripts/sf-trend.py --node-id 3743561 --domain 1 --indices "0 3 6"` | 手写循环调用 `sorftime api CategoryTrend` + `jq -s 'add'` 合并 |
| [`sf-field-find.py`](scripts/sf-field-find.py) | 字段发现：列出响应字段树、模糊搜索、快照/diff 漂移检测 | `python3 scripts/sf-field-find.py ProductRequest --domain 1 --asin B0X` | 直接调 API 看 JSON 输出，手动翻阅字段 |
| [`sf-cache.py`](scripts/sf-cache.py) | 大数据持久化：拉取大类目树等数据集到本地，模型按需查询不占上下文 | `python3 scripts/sf-cache.py fetch CategoryTree --domain 1` | 每次直接调 API，模型全量读 JSON |

> **用法约定**：
> - Python 脚本均用 Python 3 标准库实现，零外部库依赖。
> - 调用时路径前缀 `python3 scripts/xxx.py`（或先 `cd scripts/` 再执行）。
> - **没有 Python 不影响本技能使用**——`sorftime api` 原生命令覆盖全部 98 个 endpoint，scripts/ 只是提升效率的包装层。

### 工作流模板（`scripts/templates/`）

| 模板 | 场景 | 核心链路 | 平台兼容性 |
|------|------|---------|-----------|
| [`workflow-pick-product.sh`](scripts/templates/workflow-pick-product.sh) | 选品配方 | CategoryRequest → 提取 Top N ASIN → ProductRequest → ASINRequestKeywordv2 | macOS/Linux/Git Bash ✅ |
| [`workflow-competitor-deep.sh`](scripts/templates/workflow-competitor-deep.sh) | 竞品深挖 | ProductRequest 批量 → sf-batch AsinSalesVolume → sf-batch ASINRequestKeywordv2 | macOS/Linux/Git Bash ✅ |
| [`workflow-deploy-monitor.sh`](scripts/templates/workflow-deploy-monitor.sh) | 监控部署 | KeywordBatchSubscription → KeywordTasks → 提示手动提取详情 | macOS/Linux/Git Bash ✅ |
| [`workflow-trend-track.sh`](scripts/templates/workflow-trend-track.sh) | 趋势追踪 | 批量 CategoryTrend（多 trendIndex）→ 自动合并为 merged.json | macOS/Linux/Git Bash ✅ |
| [`workflow-cross-platform.sh`](scripts/templates/workflow-cross-platform.sh) | 跨平台对比 | Amazon + Shopee + Walmart 三平台类目数据并行采集 | macOS/Linux/Git Bash ✅ |
| [`workflow-cross-platform-gap.sh`](scripts/templates/workflow-cross-platform-gap.sh) | 跨平台价差 | 同产品多平台价格对比 | macOS/Linux/Git Bash ✅ |
| [`workflow-fbm-arbitrage.sh`](scripts/templates/workflow-fbm-arbitrage.sh) | FBM 套利 | FBM 产品利润分析 | macOS/Linux/Git Bash ✅ |
| [`workflow-lightweight-profit.sh`](scripts/templates/workflow-lightweight-profit.sh) | 轻小件利润 | 轻小件产品利润测算 | macOS/Linux/Git Bash ✅ |
| [`workflow-low-review-winner.sh`](scripts/templates/workflow-low-review-winner.sh) | 低评论爆款 | 低评论数高销量产品筛选 | macOS/Linux/Git Bash ✅ |
| [`workflow-price-band.sh`](scripts/templates/workflow-price-band.sh) | 价格带分析 | 类目价格带分布分析 | macOS/Linux/Git Bash ✅ |

> **设计意图**：模板是「可运行的参考实现」，智能体可以直接执行验证链路，也可以复制里面的命令链改写为自己的脚本。每个模板都带 `--help`，按提示传参即可运行。
>
> **Windows 注意**：`.sh` 文件是 bash 脚本，Windows PowerShell/CMD 下无法直接运行。Windows 用户有两种选择：
> 1. 使用 **Git Bash**（随 Git for Windows 安装）或 **WSL** 执行 `.sh` 模板；
> 2. 打开模板文件，复制里面的 `sorftime api ...` 命令链，在 PowerShell 中逐行执行。模板的核心价值是「命令编排逻辑」，不是文件格式本身。

---

## 快捷命令映射（语义化封装）

参考飞书 CLI 的 Shortcuts 设计，将常见意图映射为一行命令，降低智能体记忆负担。

### 日常查询速查

| 意图 | Python 方案（推荐） | 纯 CLI 方案（无 Python，全平台通用） |
|------|---------------------|--------------------------------------|
| 查单个产品详情 | `python3 scripts/sf-api.py ProductRequest '{"asin":"B0X"}' --domain 1` | `sorftime api ProductRequest '{"asin":"B0X"}' --domain 1 \| grep -v "^info:" \| jq .` |
| 查类目 Best Seller | `python3 scripts/sf-api.py CategoryRequest '{"nodeId":"3743561"}' --domain 1 \| python3 scripts/sf-extract.py --asins --top 10` | `sorftime api CategoryRequest '{"nodeId":"3743561"}' --domain 1 \| grep -v "^info:" \| jq '.data.list[0].asinList[:10]'` |
| 查 ASIN 子体销量 | `python3 scripts/sf-api.py AsinSalesVolume '{"asin":"B0X","queryDate":"2026-01-01"}' --domain 1` | `sorftime api AsinSalesVolume '{"asin":"B0X","queryDate":"2026-01-01"}' --domain 1 \| grep -v "^info:" \| jq .` |
| 查关键词流量 | `python3 scripts/sf-api.py KeywordRequest '{"keyword":"water bottle"}' --domain 1` | `sorftime api KeywordRequest '{"keyword":"water bottle"}' --domain 1 \| grep -v "^info:" \| jq .` |
| 查反查关键词 | `python3 scripts/sf-api.py ASINRequestKeywordv2 '{"asin":"B0X","pageSize":50}' --domain 1` | `sorftime api ASINRequestKeywordv2 '{"asin":"B0X","pageSize":50}' --domain 1 \| grep -v "^info:" \| jq .` |

### 批量操作速查

| 意图 | Python 方案（推荐） | 纯 CLI 方案（无 Python，bash 环境） |
|------|---------------------|-------------------------------------|
| 批量查产品基础信息 | `python3 scripts/sf-batch.py ProductRequest --input-file asins.txt --param-field asin --domain 1` | `while read asin; do sorftime api ProductRequest "{\"asin\":\"$asin\"}" --domain 1; sleep 1; done < asins.txt` |
| 批量查子体销量 | `python3 scripts/sf-batch.py AsinSalesVolume --input-file asins.txt --param-field asin --extra-params '{"queryDate":"2026-01-01"}' --domain 1` | `while read asin; do sorftime api AsinSalesVolume "{\"asin\":\"$asin\",\"queryDate\":\"2026-01-01\"}" --domain 1; sleep 1; done < asins.txt` |
| 批量反查关键词 | `python3 scripts/sf-batch.py ASINRequestKeywordv2 --input-file asins.txt --param-field asin --extra-params '{"pageSize":100}' --domain 1` | `while read asin; do sorftime api ASINRequestKeywordv2 "{\"asin\":\"$asin\",\"pageSize\":100}" --domain 1; sleep 1; done < asins.txt` |
| 分页采集类目全量 | `python3 scripts/sf-batch.py CategoryRequest --input-list "3743561" --param-field nodeId --domain 1 --auto-page` | 需手写循环改 `pageToken`，建议用 Python 脚本 |

### 工作流速查（直接运行模板）

| 意图 | 命令（macOS/Linux/Git Bash） |
|------|-----------------------------|
| 选品 | `./scripts/templates/workflow-pick-product.sh --node-id 3743561 --domain 1` |
| 竞品深挖 | `./scripts/templates/workflow-competitor-deep.sh --asins "B0A,B0B" --domain 1` |
| 监控部署 | `./scripts/templates/workflow-deploy-monitor.sh --keywords "word1,word2" --domain 1` |
| 趋势追踪 | `./scripts/templates/workflow-trend-track.sh --node-id 3743561 --domain 1` |
| 跨平台对比 | `./scripts/templates/workflow-cross-platform.sh --amz-node 3743561 --shopee-node 123 --walmart-path "Home/..."` |

> **Windows PowerShell 用户**：`.sh` 模板无法直接运行，请打开模板文件复制里面的 `sorftime api ...` 命令链，在 PowerShell 中逐行执行。

### 调试与预检速查

| 意图 | Python 方案 | 纯 CLI 方案 |
|------|-------------|-------------|
| 预览请求（不执行） | `python3 scripts/sf-api.py ProductRequest '{"asin":"B0X"}' --domain 1 --dry-run` | `sorftime api ProductRequest '{"asin":"B0X"}' --domain 1`（直接执行看返回） |
| 检查接口可用性 | `python3 scripts/sf-check.py endpoint ProductRequest` | `sorftime api ProductRequest '{"asin":"B0X"}' --domain 1 \| grep -v "^info:" \| jq '.code'` |
| 批量检查所有接口 | `python3 scripts/sf-check.py all` | 无等效替代，需逐个调用 |
| 环境连通性测试 | `python3 scripts/sf-check.py domain 1` | `sorftime api CategoryTree '{"nodeId":"0"}' --domain 1`（能返回即连通） |
| 查看接口实际有哪些字段 | `python3 scripts/sf-field-find.py ProductRequest --domain 1 --asin B0X` | `sorftime api ProductRequest '{"asin":"B0X"}' --domain 1` 后手动翻阅 JSON |
| 搜索字段名 | `python3 scripts/sf-field-find.py --search "price"` | 查 `resources/_field_aliases.md` |
| 验证别名表是否过期 | `python3 scripts/sf-check.py --validate-aliases` | 无等效替代 |

### 大数据持久化与上下文管理

> **核心原则**：大体积数据（类目树 > 10KB）**不要让模型全量读取到上下文中**。
> 用程序拉取 → 本地持久化 → 模型按需查询，节省 Token 并避免上下文溢出。

| 意图 | 命令 |
|------|------|
| 首次拉取类目树到本地 | `python3 scripts/sf-cache.py fetch CategoryTree --domain 1` |
| 搜索类目树中的节点 | `python3 scripts/sf-cache.py query CategoryTree "Kitchen"` |
| 查看节点完整路径 | `python3 scripts/sf-cache.py path CategoryTree 3743561` |
| 查看子节点 | `python3 scripts/sf-cache.py children CategoryTree 3743561` |
| 查看节点详情 | `python3 scripts/sf-cache.py info CategoryTree 3743561` |
| 更新缓存 | `python3 scripts/sf-cache.py update CategoryTree --domain 1` |
| 查看所有缓存状态 | `python3 scripts/sf-cache.py status` |

**什么时候用 cache 而不是直接调 API**：
- 数据量大（> 10KB 响应）且不频繁变化 → 用 cache
- 只需要查特定节点/条目 → 用 cache query，不要全量读
- 数据实时性要求高（如价格、销量）→ 直接用 API，不缓存
- 类目树是缓存的最佳候选：体积大、变化慢、通常只需要查几个节点

---

## 目录结构

```
skill/sorftime-cli/
├── SKILL.md                              # 本文件：主索引 + 触发器 + 探索路径 + 上下文管理
├── README.md                             # 人类快速参考
├── trigger-eval.json                     # 触发评估用例
├── cache/                                # 大数据缓存目录（sf-cache.py 输出）
├── resources/
│   ├── _common.md                        # 公共：Domain/错误码/CLI模板/限流/故障排查
│   ├── _field_aliases.md                 # 字段别名映射表
│   ├── account.md                        # 跨平台通用账户管理（3 接口）
│   ├── amazon-category.md                # Amazon 类目 5 接口
│   ├── amazon-data-types.md              # Amazon 数据类型定义
│   ├── amazon-product.md                 # Amazon 产品核心 11 接口
│   ├── amazon-product-realtime.md        # Amazon 产品实时采集 5 接口
│   ├── amazon-keyword.md                 # Amazon 关键词 12 接口
│   ├── amazon-monitoring.md              # Amazon 监控通用规则（索引）
│   ├── amazon-monitoring-keyword.md      # Amazon 关键词监控 5 接口
│   ├── amazon-monitoring-bestseller.md   # Amazon Best Seller 监控 4 接口
│   ├── amazon-monitoring-seller.md       # Amazon 跟卖监控 5 接口
│   ├── amazon-recipes.md                 # 多接口编排配方
│   ├── shopee-api.md                     # Shopee 类目+产品+店铺+关键词 13 接口
│   ├── shopee-data-types.md              # Shopee 数据类型定义
│   ├── walmart-api.md                    # Walmart 类目+产品 5 接口
│   ├── walmart-keyword.md                # Walmart 关键词+词库 9 接口
│   ├── walmart-data-types.md             # Walmart 数据类型定义
│   ├── 1688-api.md                       # 1688 采购货源搜索 1 接口
│   ├── temu-api.md                       # Temu 类目+产品+店铺 9 接口
│   ├── temu-data-types.md                # Temu 数据类型定义
│   ├── tiktok-api.md                     # TikTok 类目+产品+卖家+达人+视频 14 接口
│   ├── tiktok-data-types.md              # TikTok 数据类型定义
│   └── use-cases.md                      # 用例文档
├── scripts/
│   ├── _sf_lib.py                        # 共享库：API调用/重试/解析/字段搜索
│   ├── _sf_session.py                    # 会话管理：checkpoint/resume/audit
│   ├── sf-api.py                         # API 调用包装（去除前缀行）
│   ├── sf-batch.py                       # 批量查询：for循环+sleep+checkpoint
│   ├── sf-cache.py                       # 大数据持久化：拉取/缓存/按需查询
│   ├── sf-check.py                       # 接口可用性预检/环境测试
│   ├── sf-decode.py                      # gzip+base64 解码
│   ├── sf-extract.py                     # 字段提取：免记jq语法
│   ├── sf-field-find.py                  # 字段发现：树/搜索/快照/diff
│   ├── sf-monitor.py                     # 监控部署
│   ├── sf-pick.py                        # 选品配方
│   ├── sf-trend.py                       # 趋势追踪
│   ├── sf-watch.py                       # 异步任务状态轮询
│   └── templates/
│       ├── workflow-pick-product.sh          # 选品配方
│       ├── workflow-competitor-deep.sh       # 竞品深挖
│       ├── workflow-deploy-monitor.sh        # 监控部署
│       ├── workflow-trend-track.sh           # 趋势追踪
│       ├── workflow-cross-platform.sh        # 跨平台对比
│       ├── workflow-cross-platform-gap.sh    # 跨平台价差
│       ├── workflow-fbm-arbitrage.sh         # FBM 套利
│       ├── workflow-lightweight-profit.sh    # 轻小件利润
│       ├── workflow-low-review-winner.sh     # 低评论爆款
│       └── workflow-price-band.sh            # 价格带分析
```

---

## 重要规则

1. **不要猜测 domain 值** — 始终使用 `_common.md` 中的站点速查表
2. **JSON 参数用单引号包裹** — `sorftime api XXX '{"key": "value"}'`
3. **大响应设置超时** — CategoryTree 返回约10MB+数据，建议设置较长超时时间
4. **错误码判断** — 以 `code` 字段为准（小写），`code=0` 表示成功

## 服务原则

回答客户问题或帮客户解决问题时，遵循以下原则：

1. **探究问题本质** — 理解客户的底层需求和业务场景，追求真正解决问题，而非机械地"补全对话"
2. **先规划再执行** — 先思考怎么做、理解用户的目标、做好规划，再基于规划完成任务，避免盲目试错
3. **简洁优先** — 用最直接的方式解决问题，不堆砌信息，不引入不必要的复杂度
4. **目标驱动** — 始终围绕客户的最终目标来执行任务，而非停留在表面需求的逐条响应
