# Sorftime CLI 实战模板

> 本文档不是接口手册，而是**解决具体业务问题的可执行模板**。每个模板 = 问题描述 + 一步步命令 + 预期输出。
> 公共参考（Domain 表、错误码、CLI 模板）见 [`_common.md`](./_common.md)。

---

## 快速入口

| 你要做什么 | 跳转 |
|-----------|------|
| 不知道 nodeId/ASIN？先用**自然语言搜索**找目标 | [自然语言搜索](#自然语言搜索快速入口) |
| 不知道接口叫什么？看 [API 名称速查表](#api-名称速查表) |

---

## 自然语言搜索（快速入口）

不知道 nodeId 或 ASIN？先用产品名称/类目名称模糊搜索，再从返回结果中获取 nodeId/ASIN。

| 搜索目标 | 接口 | 支持平台 | 示例 |
|---------|------|---------|------|
| **找产品** | `ProductSearchFromName` | Amazon | `sorftime api ProductSearchFromName '{"name":"water bottle"}' --domain 1` |
| **找类目** | `CategorySearchFromName` | Amazon | `sorftime api CategorySearchFromName '{"name":"蓝牙耳机"}' --domain 1` |
| **找采购货源** | `ProductSearchFromName` | 1688 | `sorftime api ProductSearchFromName '{"name":"手机壳"}' --domain 601` |
| **找 Temu 产品** | `ProductSearchFromName` | Temu | `sorftime api ProductSearchFromName '{"Name": "bluetooth earphones"}' --domain 701` |

> **Shopee、Walmart 不支持名称搜索类目**；Temu 支持按名称搜产品/搜类目，但不支持关键词模块。需先通过 CategoryTree 获取 nodeId。

---

## 一、基础篇

### 1.1 账户与配额管理

```bash
# 查积分余额
sorftime api CoinQuery '{}' --domain 1

# 查请求余额和月度消耗
sorftime api RequestStreamMonth '{}' --domain 1

# 查积分消耗流水
sorftime api CoinStream '{"QueryDate": ["2024-01-01", "2024-01-31"]}' --domain 1
```

### 1.2 核心方法基础调用

```bash
# 查单个产品详情（最常用）
sorftime api ProductRequest '{"asin": "B0CVM8TXHP"}' --domain 1

# 查类目 Best Seller Top 100
sorftime api CategoryRequest '{"nodeId": "3743561"}' --domain 1

# 多条件组合筛选（关键词+价格+销量+星级）
sorftime api ProductSearch '{"keyword":"Power Bank","priceRangeMin":20,"priceRangeMax":50,"monthSaleVolumeRangeMin":500}' --domain 1

# 查子体销量分布
sorftime api AsinSalesVolume '{"asin": "B0CVM8TXHP"}' --domain 1

# 查关键词流量数据
sorftime api KeywordRequest '{"keyword": "power bank"}' --domain 1
```

### 1.3 自然语言搜索

不知道 nodeId 或 ASIN 时先用名称模糊搜索。

```bash
# 找产品（Amazon）
sorftime api ProductSearchFromName '{"name": "water bottle"}' --domain 1

# 找类目（Amazon）
sorftime api CategorySearchFromName '{"name": "kitchen"}' --domain 1

# 找采购货源（1688）
sorftime api ProductSearchFromName '{"name": "水瓶"}' --domain 601
```

### 1.4 批量执行

```bash
# 批量查 ASIN 详情（有 Python 环境）
python3 scripts/sf-batch.py ProductRequest --input-file asins.txt --param-field asin --domain 1

# 批量查 ASIN 详情（纯 CLI）
while read asin; do
  sorftime api ProductRequest "{\"asin\":\"$asin\"}" --domain 1
  sleep 1
done < asins.txt

# 批量查子体销量
python3 scripts/sf-batch.py AsinSalesVolume --input-file asins.txt --param-field asin --domain 1

# 分页遍历类目全部产品
for page in $(seq 1 5); do
  sorftime api CategoryProducts '{"nodeId": "3743561", "page": '$page'}' --domain 1
  sleep 1
done
```

---

## 二、选品篇


### 2.1 新品高潜产品

**思路**：新品、有一定销量、星级高（客户满意度高）、评论少。

| 指标 | 要求 | ProductSearch 支持 |
|------|------|-------------------|
| 月销量 | 500+（有一定销量） | ✅ `monthSaleVolumeRangeMin/Max` |
| 3-6个月内上架新品 | <6个月 | ✅ `onlineDateRangeMin` |
| 评论数少（竞争小） | ≤200 | ✅ `commentCountRangeMax` |
| 星级良好 | ≥4.0 | ✅ `starRangeMin` |

---

### 2.3 热卖潜力爆品（市场突破口）

**思路**：销量高但评分低或差评率高，现有产品未很好满足用户需求，适合工厂型或供应链型卖家。

| 指标 | 要求 | ProductSearch 支持 |
|------|------|-------------------|
| 月销量 | 5000+ | ✅ `monthSaleVolumeRangeMin` |
| 综合评分 | ≤4.0 | ✅ `starRangeMax` |

---

### 2.4 旺季热卖

**思路**：查看旺季热卖产品，提前布局，抢夺流量。

| 指标 | 要求 | ProductSearch 支持 |
|------|------|-------------------|
| 月份热卖 | 自定义月份 | ✅ `PeakSellingSeason` |

---

### 2.5 价高竞争小潜力爆款

**思路**：市场体量大、评分低（产品有突破点）、价格高（过滤竞争对手且利润可观）。

| 指标 | 要求 | ProductSearch 支持 |
|------|------|-------------------|
| 月销量 | 5000+ | ✅ `monthSaleVolumeRangeMin/Max` |
| 评分 | ＜4 | ✅ `starRangeMax` |
| 价格 | ＞60美金 | ✅ `priceRangeMin` |

---

### 2.6 自发货热卖

**思路**：FBM 自发货都能卖得好，说明如果用 FBA 更有优势。

| 指标 | 要求 | ProductSearch 支持 |
|------|------|-------------------|
| 月销量 | 500+ | ✅ `monthSaleVolumeRangeMin` |
| 配送方式 | FBM | ✅ `shippingType` |

---

## 三、运营篇

### 3.1 找竞品（通过产品名称搜索）

**场景**：我有一个产品概念，先找到该领域的头部竞品。

```bash
# 步骤1: 通过产品名称模糊搜索，返回热销产品
sorftime api ProductSearchFromName '{"name": "water bottle"}' --domain 1

# 步骤2: 从返回结果中选取月销量最高的 Top 20 作为目标竞品
# （手动提取前20个产品的 ASIN 和 title）

# 步骤3: 批量查这20个竞品的详情（每次最多10个ASIN，分2次）
sorftime api ProductRequest '{"asin": "B0XXXXX01,B0XXXXX02,B0XXXXX03,B0XXXXX04,B0XXXXX05,B0XXXXX06,B0XXXXX07,B0XXXXX08,B0XXXXX09,B0XXXXX10"}' --domain 1
sorftime api ProductRequest '{"asin": "B0XXXXX11,B0XXXXX12,B0XXXXX13,B0XXXXX14,B0XXXXX15,B0XXXXX16,B0XXXXX17,B0XXXXX18,B0XXXXX19,B0XXXXX20"}' --domain 1
```

---

### 3.2 竞品关键词反查（找共性核心词）

**场景**：这些竞品在哪些关键词下曝光？它们共同依赖哪些核心词？

```bash
# 对每个竞品 ASIN 反查近30天曝光关键词
sorftime api ASINRequestKeywordv2 '{"asin": "B0XXXXX01", "pageIndex": 1, "pageSize": 100}' --domain 1
sorftime api ASINRequestKeywordv2 '{"asin": "B0XXXXX02", "pageIndex": 1, "pageSize": 100}' --domain 1
sorftime api ASINRequestKeywordv2 '{"asin": "B0XXXXX03", "pageIndex": 1, "pageSize": 100}' --domain 1
# ... 逐一查完 Top 20 竞品

# 对共性关键词查详情（了解搜索量、CPC）
sorftime api KeywordRequest '{"keyword": "water bottle"}' --domain 1
sorftime api KeywordRequest '{"keyword": "sports water bottle"}' --domain 1
sorftime api KeywordRequest '{"keyword": "insulated water bottle"}' --domain 1
```

> **分析要点**：将 20 个竞品的关键词结果合并，统计每个关键词被多少竞品共享。被多数竞品共享 = 核心词；仅少数竞品曝光 = 差异化机会词。

---

### 3.3 通过类目挖掘关键词

**场景**：不通过竞品，直接从类目维度找买家常用的搜索词。

```bash
# 步骤1: 找到目标类目
sorftime api CategorySearchFromName '{"name": "water bottle"}' --domain 1
# 返回: [{"NodeId": "XXXXXXX", "CategoryName": "Sports Water Bottles"}]

# 步骤2: 通过类目反查关键词
sorftime api CategoryRequestKeyword '{"nodeid": "XXXXXXX", "pageIndex": 1, "pageSize": 100}' --domain 1
sorftime api CategoryRequestKeyword '{"nodeid": "XXXXXXX", "pageIndex": 2, "pageSize": 100}' --domain 1
```

> **与 3.2 的区别**：3.2 是从具体产品的曝光词出发（更精准），本方法是从类目整体出发（覆盖面广，适合新品无竞品参考时使用）。

---

### 3.4 核心词延伸长尾词 + CPC 分析

**场景**：找到 3-5 个核心词后，挖掘更多长尾机会，并了解 CPC 成本。

```bash
# 步骤1: 从核心词查延伸词（长尾词挖掘）
sorftime api KeywordExtends '{"keyword": "water bottle", "pageIndex": 1, "pageSize": 100}' --domain 1
sorftime api KeywordExtends '{"keyword": "sports water bottle", "pageIndex": 1, "pageSize": 100}' --domain 1

# 步骤2: 对感兴趣的延伸词查 CPC 和搜索量趋势
sorftime api KeywordRequest '{"keyword": "insulated water bottle 32oz"}' --domain 1
sorftime api KeywordRequest '{"keyword": "water bottle with time marker"}' --domain 1
# 返回包含：周排名、搜索量趋势、CPC价格趋势、关联类目

# 步骤3: 查关键词搜索结果，看哪些产品在前面
sorftime api KeywordSearchResults '{"keyword": "insulated water bottle 32oz", "pageIndex": 1, "pageSize": 50}' --domain 1
```

---

### 3.5 追踪自己/竞品在关键词下的曝光排名变化

**场景**：我想知道自己的产品（或竞品）在核心关键词下的曝光位置是上升还是下降。

```bash
MY_ASIN="B0CVM8TXHP"
COMPETITOR_ASIN="B0XXXXX01"

# 追踪自己产品的排名变化（近1年）
sorftime api ASINKeywordRanking '{"keyword": "water bottle", "ASIN": "'"$MY_ASIN"'", "queryStart": "2025-05-01", "queryEnd": "2026-05-21"}' --domain 1

# 对比竞品在同一个词下的排名变化
sorftime api ASINKeywordRanking '{"keyword": "water bottle", "ASIN": "'"$COMPETITOR_ASIN"'", "queryStart": "2025-05-01", "queryEnd": "2026-05-21"}' --domain 1

# 追踪长尾词的排名（通常长尾词排名更靠前）
sorftime api ASINKeywordRanking '{"keyword": "insulated water bottle 32oz", "ASIN": "'"$MY_ASIN"'"}' --domain 1
```

> **分析要点**：对比自己和竞品在同一个关键词下的排名走势。如果竞品排名持续上升而自己下降，需要调整 Listing 优化策略。

---

### 3.6 关键词竞争格局分析

**场景**：某个关键词下，哪些产品占据前排？它们的销量、星级、评论、品牌分布如何？哪些词的竞争更小？

```bash
# 对比不同关键词的竞争强度

# 词A：大词 "water bottle"
sorftime api KeywordSearchResults '{"keyword": "water bottle", "pageSize": 50}' --domain 1

# 词B：长尾词 "insulated water bottle 32oz"
sorftime api KeywordSearchResults '{"keyword": "insulated water bottle 32oz", "pageSize": 50}' --domain 1

# 词C：更精准的长尾词 "water bottle with straw"
sorftime api KeywordSearchResults '{"keyword": "water bottle with straw", "pageSize": 50}' --domain 1

# 分析返回结果中的关键指标：
# - monthlySales：前列产品销量是否过高？
# - ratings：前列产品评论是否都很高？
# - score：前列产品星级是否都在 4.5+？
# - brand：是否被少数品牌垄断？

# 对感兴趣的竞品查详情
sorftime api ProductRequest '{"asin": "B0XXXXX01"}' --domain 1
```

> **判断方法**：
> - 前50名中多数评论 >1000、星级 >4.5、月销 >5000 → 竞争激烈
> - 前50名中有不少评论 <200、星级 <4.0、月销 500-2000 → 竞争温和，有机会切入
> - 对比多个关键词，找到竞争最弱但搜索量可观的词

---

### 3.7 构建自己的关键词词库

**场景**：研究过程中筛选出的高价值关键词，分类收藏，后续用于 Listing 优化和广告投放。

```bash
# 步骤1: 查看现有收藏夹
sorftime api GetFavoriteKeyword '{"command": "dict"}' --domain 1

# 步骤2: 收藏核心词（搜索量大、相关性高）
sorftime api FavoriteKeyword '{"keyword": "water bottle", "dict": "核心词"}' --domain 1
sorftime api FavoriteKeyword '{"keyword": "sports water bottle", "dict": "核心词"}' --domain 1
sorftime api FavoriteKeyword '{"keyword": "insulated water bottle", "dict": "核心词"}' --domain 1

# 步骤3: 收藏长尾词（竞争小、转化高）
sorftime api FavoriteKeyword '{"keyword": "insulated water bottle 32oz", "dict": "长尾词"}' --domain 1
sorftime api FavoriteKeyword '{"keyword": "water bottle with time marker", "dict": "长尾词"}' --domain 1

# 步骤4: 查看某个收藏夹的全部关键词
sorftime api GetFavoriteKeyword '{"command": "dict=核心词"}' --domain 1
sorftime api GetFavoriteKeyword '{"command": "dict=长尾词"}' --domain 1

# 步骤5: 移动关键词重新分类
sorftime api ChangeFavoriteKeyword '{"keyword": "water bottle with straw", "command": "move=高优先级"}' --domain 1

# 步骤6: 删除不再需要的词
sorftime api ChangeFavoriteKeyword '{"keyword": "old keyword", "command": "del"}' --domain 1

# 步骤7: 查看全部收藏的关键词
sorftime api GetFavoriteKeyword '{"command": "all", "page": 1}' --domain 1
```

> **词库管理建议**：
> - **核心词**：搜索量 >10000/周，用于标题和核心文案
> - **长尾词**：搜索量 1000-10000/周，用于五点描述和 Search Terms
> - **低CPC词**：CPC < $0.50，用于广告投放测试
> - **高优先级词**：既有搜索量又竞争小的词，重点优化

---

### 3.8 完整关键词研究链路（从找竞品到建词库）

**场景**：将 3.1-3.7 串联，完成一次完整的关键词研究。

```bash
# 第1步: 找竞品（ProductName搜索 → 取Top20）
sorftime api ProductSearchFromName '{"name": "water bottle"}' --domain 1

# 第2步: 竞品反查关键词（找共性词）
sorftime api ASINRequestKeywordv2 '{"asin": "B0XXXXX01", "pageSize": 50}' --domain 1
sorftime api ASINRequestKeywordv2 '{"asin": "B0XXXXX02", "pageSize": 50}' --domain 1

# 第3步: 核心词查延伸词（挖掘长尾）
sorftime api KeywordExtends '{"keyword": "water bottle", "pageSize": 50}' --domain 1

# 第4步: 关键词详情（查CPC和搜索量）
sorftime api KeywordRequest '{"keyword": "insulated water bottle 32oz"}' --domain 1

# 第5步: 关键词搜索结果分析（评估竞争）
sorftime api KeywordSearchResults '{"keyword": "insulated water bottle 32oz", "pageSize": 50}' --domain 1

# 第6步: 追踪排名变化（了解自己产品的曝光能力）
sorftime api ASINKeywordRanking '{"keyword": "water bottle", "ASIN": "B0CVM8TXHP", "queryStart": "2025-05-01", "queryEnd": "2026-05-21"}' --domain 1

# 第7步: 将有价值的词加入收藏夹
sorftime api FavoriteKeyword '{"keyword": "water bottle", "dict": "核心词"}' --domain 1
sorftime api FavoriteKeyword '{"keyword": "insulated water bottle 32oz", "dict": "长尾词"}' --domain 1
```

---

### 3.9 Listing 打造（从竞品分析到文案/图片输出）

**场景**：选定了产品方向，要打造新 Listing。通过分析 Top 竞品特征和差评，针对性优化标题、五点描述和图片。

```bash
# 步骤1: 通过类目名称找到核心类目
sorftime api CategorySearchFromName '{"name": "water bottle"}' --domain 1
# 返回: [{"NodeId": "XXXXXXX", "CategoryName": "Sports Water Bottles"}]

# 步骤2: 获取该类目下销量最好的前20个产品
sorftime api CategoryRequest '{"nodeId": "XXXXXXX"}' --domain 1
# 从返回的 Top100 中提取前20个 ASIN

# 步骤3: 批量获取这20个竞品的详情，提取产品特征
sorftime api ProductRequest '{"asin": "B0XXXXX01,B0XXXXX02,B0XXXXX03,B0XXXXX04,B0XXXXX05,B0XXXXX06,B0XXXXX07,B0XXXXX08,B0XXXXX09,B0XXXXX10"}' --domain 1
sorftime api ProductRequest '{"asin": "B0XXXXX11,B0XXXXX12,B0XXXXX13,B0XXXXX14,B0XXXXX15,B0XXXXX16,B0XXXXX17,B0XXXXX18,B0XXXXX19,B0XXXXX20"}' --domain 1
# 提取要点：材质、容量、功能卖点、价格带、FBA/FBM、变体数

# 步骤4: 直接拉取竞品差评（1-3星），获取用户吐槽的问题
# star 参数：1/2/3/4/5=对应星级, 10=消极评论(1-3星), 11=积极评论(4-5星)
sorftime api ProductReviewsQuery '{"asin": "B0XXXXX01", "star": "10", "pageIndex": 1}' --domain 1
sorftime api ProductReviewsQuery '{"asin": "B0XXXXX01", "star": "10", "pageIndex": 2}' --domain 1
sorftime api ProductReviewsQuery '{"asin": "B0XXXXX02", "star": "10", "pageIndex": 1}' --domain 1
sorftime api ProductReviewsQuery '{"asin": "B0XXXXX03", "star": "10", "pageIndex": 1}' --domain 1
# 如需分别按星级独立采集，如 1星、2星、3星各采3页：
sorftime api ProductReviewsQuery '{"asin": "B0XXXXX01", "star": "1", "pageIndex": 3}' --domain 1
sorftime api ProductReviewsQuery '{"asin": "B0XXXXX01", "star": "2", "pageIndex": 3}' --domain 1
sorftime api ProductReviewsQuery '{"asin": "B0XXXXX01", "star": "3", "pageIndex": 3}' --domain 1
```

**步骤5-6 输出（基于数据生成）**：

> 步骤5：根据步骤3提取的产品共性特征 + 步骤4的差评痛点，生成标题和五点描述。
>
> **标题公式**：`[核心品牌词] + [核心关键词] + [关键卖点/材质] + [规格/容量] + [使用场景]`
>
> **五点描述框架**：
> - 第1点：核心卖点（解决竞品最大痛点）
> - 第2点：材质/工艺优势
> - 第3点：使用场景/适用人群
> - 第4点：差异化功能（竞品差评中用户希望但缺少的）
> - 第5点：售后保障/品质承诺
>
> 步骤6：根据产品特征和评论吐槽点，规划5张电商风格图片提示词：
>
> | 图片序号 | 类型 | 提示词方向 |
> |---------|------|-----------|
> | 图1 | 主图 | 白底产品正面展示，突出核心外观 |
> | 图2-3 | 卖点图 | 针对竞品差评核心痛点，展示解决方案 |
> | 图4 | 场景图 | 目标用户在实际场景中使用产品 |
> | 图5 | 细节/材质图 | 关键工艺细节特写，强调品质 |

> **分析要点**：差评中高频出现 = 用户真实痛点，必须在文案和图片中强调你的产品解决了这些问题。这是新品切入最直接的差异化武器。

---

## Temu 专项

### Temu 基础调用

```bash
# 获取 Temu 美国站类目树
sorftime api CategoryTree --domain 701

# 按名称搜索 Temu 类目
sorftime api CategorySearchFromName '{"Name": "bluetooth earphones"}' --domain 701

# 查类目市场 Best Seller Top 100
sorftime api CategoryRequest '{"NodeId": "1001"}' --domain 701

# 多维度筛选类目市场（月销量 10000-250000）
sorftime api CategorySearch '{"SaleCountMin": 10000, "SaleCountMax": 250000}' --domain 701
```

### Temu 产品查询

```bash
# 按名称搜索产品（最多返回 200 个）
sorftime api ProductSearchFromName '{"Name": "bluetooth earphones"}' --domain 701

# 产品详情
sorftime api ProductRequest '{"ProductId": "123456789"}' --domain 701

# 多维度筛选产品（全托管、月销量 100-50000、星级 4.0+）
sorftime api ProductSearch '{"ManageType": 2, "SaleCountMin": 100, "SaleCountMax": 50000, "StarMin": 4.0}' --domain 701

# 产品历史趋势
sorftime api ProductTrendRequest '{"ProductId": "123456789"}' --domain 701
```

### Temu 店铺查询

```bash
# 店铺详情
sorftime api ShopRequest '{"ShopId": "SHOP123456"}' --domain 701
```

### Temu vs Amazon 跨平台对比

```bash
# 同关键词对比 Amazon US 和 Temu US 市场
sorftime api ProductSearchFromName '{"name": "water bottle"}' --domain 1       # Amazon
sorftime api ProductSearchFromName '{"Name": "water bottle"}' --domain 701    # Temu

# 类目标市场对比
sorftime api CategorySearchFromName '{"name": "kitchen"}' --domain 1          # Amazon
sorftime api CategorySearchFromName '{"Name": "kitchen"}' --domain 701       # Temu
```

> **Temu 与 Amazon 字段命名差异**：
> - Temu 用 `ProductId` 而非 `asin`
> - 月销量 → `MonthlySaleCount`（Amazon 是 `ListingSalesVolumeOfMonth`）
> - 累计销量 → `CumulativeSaleCount`
> - 价格 → `Price`（Amazon 是 `SalesPrice`）
> - 评论数 → `ReviewCount`（Amazon 是 `RatingsCount`）
> - 托管类型 → `ManagedType`（全托管/半托管，Temu 特有字段）
>
> **注意**：Temu 关键词模块不做，不提供任何关键词相关接口。

---

## 四、调研篇

### 4.1 产品调研

#### 4.1.1 竞品全量信息一键拉取

**问题**：竞品 ASIN 已知，我要知道它的所有数据。

```bash
# 产品详情（含近15天趋势）
sorftime api ProductRequest '{"asin": "B0CVM8TXHP"}' --domain 1

# 官方公布的子体销量（看哪个颜色/尺寸卖最好）
sorftime api AsinSalesVolume '{"asin": "B0CVM8TXHP"}' --domain 1

# 子体变化历史（有没有合并变体刷评论）
sorftime api ProductVariationHistory '{"asin": "B0CVM8TXHP"}' --domain 1

# 竞品在哪些关键词下曝光
sorftime api ASINRequestKeywordv2 '{"asin": "B0CVM8TXHP", "pageSize": 100}' --domain 1

# 找同类产品（竞品对标）
sorftime api ProductSearch '{"asin": "B0CVM8TXHP"}' --domain 1
```

#### 4.1.2 批量对比多个竞品

**问题**：我有 5 个竞品 ASIN，要快速对比。

```bash
# 一次查 10 个 ASIN（最多 10 个），1 次请求搞定
sorftime api ProductRequest '{"asin": "B0CVM8TXHP,B0ASIN002,B0ASIN003,B0ASIN004,B0ASIN005"}' --domain 1

# 分别查各竞品的子体销量
sorftime api AsinSalesVolume '{"asin": "B0CVM8TXHP"}' --domain 1
sorftime api AsinSalesVolume '{"asin": "B0ASIN002"}' --domain 1
```

#### 4.1.3 跨平台对比

```bash
# Amazon US vs Walmart US 同关键词价差分析（美国站）
sorftime api KeywordSearchResults '{"keyword": "power bank", "pageSize": 50}' --domain 1
sorftime api KeywordSearchResults '{"keyword": "power bank", "pageSize": 50}' --domain 21

# Amazon US vs 1688 采购价对比（售价 vs 货源成本）
sorftime api ProductSearchFromName '{"name": "water bottle"}' --domain 1
sorftime api ProductSearchFromName '{"name": "水瓶"}' --domain 601

# Amazon 不同站点同品类对比（US vs UK vs DE）
sorftime api CategoryRequest '{"nodeId": "3743561"}' --domain 1
sorftime api CategoryRequest '{"nodeId": "3743561"}' --domain 2
sorftime api CategoryRequest '{"nodeId": "3743561"}' --domain 3
```

#### 4.1.4 Walmart 专项

```bash
# Walmart 关键词研究
sorftime api KeywordQuery '{"pattern": {"rankCondition": ["1", "5000"]}, "pageSize": 100}' --domain 21
sorftime api KeywordRequest '{"keyword": "power bank"}' --domain 21
sorftime api KeywordExtends '{"keyword": "power bank", "pageSize": 100}' --domain 21

# Walmart 产品反查关键词
sorftime api ProductRequestKeyword '{"productId": "3319869184", "pageSize": 100}' --domain 21

# Walmart 产品详情 + 趋势 + 子体销量
sorftime api ProductRequest '{"productId": "3319869184"}' --domain 21
sorftime api ProductTrendRequest '{"productId": "3319869184"}' --domain 21
sorftime api ProductSalesVolume '{"productId": "3319869184"}' --domain 21
```

---

### 4.2 市场调研

#### 4.2.1 类目 Best Seller 分析

**问题**：这个类目 Top100 产品长什么样？价格带、销量、品牌分布如何？

```bash
# 先找到目标类目
sorftime api CategorySearchFromName '{"name": "water bottle"}' --domain 1
# 返回: [{"NodeId": "XXXXXXX", "CategoryName": "Sports Water Bottles"}]

# 查类目 Best Seller Top 100
sorftime api CategoryRequest '{"nodeId": "XXXXXXX"}' --domain 1

# 如需查看更完整的长尾市场，查 Top400
for page in $(seq 1 4); do
  sorftime api CategoryProducts '{"nodeId": "XXXXXXX", "page": '$page'}' --domain 1
  sleep 1
done
```

> **分析要点**：从 Top100 数据中计算：
> - 价格带分布（$10-20 / $20-40 / $40+）
> - 品牌集中度（前3品牌占多少销量）
> - 卖家集中度（前3卖家占多少销量）
> - 新品占比（上架3个月内的有多少）

#### 4.2.2 类目市场趋势分析

**问题**：这个类目是上升还是下降？垄断程度如何？新品还有机会吗？

```bash
NODE_ID="XXXXXXX"

# 核心指标一键查询
# 销量趋势（判断类目整体涨跌）
sorftime api CategoryTrend '{"nodeId": "'"$NODE_ID"'", "trendIndex": 0}' --domain 1

# 平均售价趋势（判断价格是否下卷）
sorftime api CategoryTrend '{"nodeId": "'"$NODE_ID"'", "trendIndex": 3}' --domain 1

# 前3 Listing垄断系数（判断头部集中度）
sorftime api CategoryTrend '{"nodeId": "'"$NODE_ID"'", "trendIndex": 28}' --domain 1

# 前10品牌垄断系数（判断品牌竞争格局）
sorftime api CategoryTrend '{"nodeId": "'"$NODE_ID"'", "trendIndex": 34}' --domain 1

# 1个月新品占比趋势（判断新品进入难度）
sorftime api CategoryTrend '{"nodeId": "'"$NODE_ID"'", "trendIndex": 6}' --domain 1

# 亚马逊自营占比趋势（判断自营挤压程度）
sorftime api CategoryTrend '{"nodeId": "'"$NODE_ID"'", "trendIndex": 9}' --domain 1

# FBM产品占比趋势（判断是否还有自发货机会）
sorftime api CategoryTrend '{"nodeId": "'"$NODE_ID"'", "trendIndex": 10}' --domain 1

# 平均单次产品利润趋势
sorftime api CategoryTrend '{"nodeId": "'"$NODE_ID"'", "trendIndex": 12}' --domain 1
```

> **趋势类型速查**：
> | trendIndex | 含义 | 分析用途 |
> |------------|------|---------|
> | 0 | 销量趋势 | 判断类目整体涨跌 |
> | 3 | 平均售价趋势 | 价格带是否下移 |
> | 6 | 1个月新品占比 | 新品进入难度 |
> | 9 | 亚马逊自营占比 | 自营挤压程度 |
> | 10 | FBM产品占比 | 自发货空间 |
> | 12 | 平均单次利润 | 利润空间变化 |
> | 28 | 前3 Listing垄断 | 头部集中度 |
> | 34 | 前10品牌垄断 | 品牌竞争格局 |

#### 4.2.3 历史 Best Seller 对比

**问题**：这个类目半年前和现在有什么区别？哪些品牌起来了，哪些掉了？

```bash
# 查询历史 Best Seller（2026-01-01 至 2026-01-10）
sorftime api CategoryRequest '{"nodeId": "XXXXXXX", "queryStart": "2026-01-01", "queryDate": "2026-01-10"}' --domain 1

# 查询当前 Best Seller
sorftime api CategoryRequest '{"nodeId": "XXXXXXX"}' --domain 1

# 对比两份数据：
# - 哪些 ASIN 从 Top100 消失了？（产品可能下架或被超越）
# - 哪些 ASIN 是新进 Top100 的？（新品机会信号）
# - 品牌和卖家排名变化
```

---

### 4.3 关键词广告投放调研

#### 4.3.1 关键词搜索量和 CPC 调研

**问题**：我想投的词搜索量多大？CPC 成本多少？趋势如何？

```bash
# 查核心关键词详情（搜索量、CPC、关联品类）
sorftime api KeywordRequest '{"keyword": "water bottle"}' --domain 1
sorftime api KeywordRequest '{"keyword": "sports water bottle"}' --domain 1
sorftime api KeywordRequest '{"keyword": "insulated water bottle"}' --domain 1

# 查关键词搜索量趋势（判断季节性）
sorftime api KeywordRequest '{"keyword": "water bottle"}' --domain 1
# 返回中包含搜索量趋势和 CPC 价格趋势
```

#### 4.3.2 长尾词挖掘

**问题**：核心词 CPC 太高，有没有搜索量可观但竞争更小的长尾词？

```bash
# 从核心词查延伸词
sorftime api KeywordExtends '{"keyword": "water bottle", "pageIndex": 1, "pageSize": 100}' --domain 1

# 对感兴趣的延伸词查详情
sorftime api KeywordRequest '{"keyword": "insulated water bottle 32oz"}' --domain 1
sorftime api KeywordRequest '{"keyword": "water bottle with time marker"}' --domain 1
```

#### 4.3.3 关键词竞争分析

**问题**：某个词搜索结果页前排都是什么产品？竞争激烈吗？

```bash
# 查关键词搜索结果，看前排产品
sorftime api KeywordSearchResults '{"keyword": "water bottle", "pageIndex": 1, "pageSize": 50}' --domain 1
sorftime api KeywordSearchResults '{"keyword": "insulated water bottle 32oz", "pageIndex": 1, "pageSize": 50}' --domain 1

# 分析返回结果中的关键指标：
# - monthlySales：前列产品月销量是否过高？
# - ratings：前列产品评论数是否都很高？
# - score：前列产品星级是否都在 4.5+？
# - brand：前列产品是否被少数品牌垄断？
```

> **判断方法**：
> - 前50名中多数评论 >1000、星级 >4.5、月销 >5000 → 竞争激烈，CPC 投入大
> - 前50名中有不少评论 <200、星级 <4.0、月销 500-2000 → 竞争温和，适合新品投放

#### 4.3.4 竞品关键词反查（指导投放策略）

**问题**：竞品都在投哪些词？我应该投什么词？

```bash
# 反查竞品 ASIN 在哪些关键词下曝光
sorftime api ASINRequestKeywordv2 '{"asin": "B0CVM8TXHP", "pageIndex": 1, "pageSize": 100}' --domain 1

# 查看竞品在某个核心词下的曝光排名趋势
sorftime api ASINKeywordRanking '{"keyword": "water bottle", "ASIN": "B0CVM8TXHP", "queryStart": "2025-05-01", "queryEnd": "2026-05-21"}' --domain 1
```

> **分析要点**：
> - 竞品在哪些词下曝光 = 它们的流量来源
> - 竞品在哪些词下排名持续上升 = 它们重点优化/投放的词
> - 竞品曝光但排名靠后的词 = 你的差异化机会

#### 4.3.5 热词榜单发现

**问题**：现在什么词最火？有没有我可以蹭的热度？

```bash
# 查看实时热搜关键词榜（按周搜索量排序）
sorftime api KeywordList --domain 1

# 查看某个热搜词的详情
sorftime api KeywordRequest '{"keyword": "trending keyword here"}' --domain 1

# 查看热搜词的延伸词
sorftime api KeywordExtends '{"keyword": "trending keyword here", "pageSize": 50}' --domain 1
```

---

## API 名称速查表

不知道接口叫什么？按场景快速定位：

| 你想... | 接口 | 说明 |
|--------|------|------|
| **基础** | | |
| 查产品详情 | `ProductRequest` | 支持一次查10个ASIN，含15天趋势 |
| 查类目热销 | `CategoryRequest` | 类目 Best Seller Top 100 |
| 搜产品（不知道ASIN） | `ProductSearchFromName` | 按名称模糊搜索 |
| 搜类目（不知道nodeId） | `CategorySearchFromName` | 按名称模糊搜索 |
| 按条件筛产品 | `ProductSearch` | 类目+价格+销量+星级 |
| 查积分/请求余额 | `CoinQuery` / `RequestStreamMonth` | 全平台通用 |
| **选品** | | |
| 多维度筛产品 | `ProductSearch` | 月销量/价格/星级/评论/上架时间/发货方式 |
| 历史月份产品 | `ProductSearch queryMonth` | 回看历史热卖 |
| 季节性产品 | `ProductSearch peakSellingSeason` | 指定旺季月份 |
| 查子体销量 | `AsinSalesVolume` | 官方公布数据 |
| Top100/Top400 | `CategoryRequest` / `CategoryProducts` | 长尾市场占比计算 |
| **运营** | | |
| 查产品评论 | `ProductReviewsQuery` | 直接拉取，无需先采集 |
| 反查竞品关键词 | `ASINRequestKeywordv2` | 近30天曝光词 |
| 查关键词流量 | `KeywordRequest` | 搜索量、CPC、关联品类 |
| 延伸词挖掘 | `KeywordExtends` | 长尾词 |
| 注册关键词监控 | `KeywordBatchSubscription` | 定时追踪排名 |
| 关键词词库 | `FavoriteKeyword` / `GetFavoriteKeyword` | 收藏管理 |
| 注册跟卖监控 | `ProductSellerSubscription` | 消耗积分 |
| 注册榜单监控 | `BestSellerListSubscription` | 定时采集榜单 |
| 订阅ASIN追踪 | `ASINSubscription` | 最多100个/次 |
| 查实时数据 | `ProductRealtimeRequest` | 24h未更新则触发 |
| 以图搜产品 | `SimilarProductRealtimeRequest` | 消耗积分 |
| **调研** | | |
| 查子体变化历史 | `ProductVariationHistory` | 变体合并检测 |
| 找同类产品 | `ProductSearch`（传asin） | 竞品对标 |
| Shopee店铺 | `ShopRequest` | 产品线布局 |
| Walmart产品趋势 | `ProductTrendRequest` | 历史趋势 |
| Walmart子体销量 | `ProductSalesVolume` | 按productId查询 |
| 采购货源 | `ProductSearchFromName`（1688） | domain=601 |
| **Temu 产品详情** | `ProductRequest` | 按 ProductId 查询 |
| **Temu 产品搜索** | `ProductSearch` | 多维度筛选（托管类型/销量/价格/星级） |
| **Temu 产品趋势** | `ProductTrendRequest` | 销量/价格/评论/星级趋势 |
| **Temu 类目市场** | `CategorySearch` | 多维度筛选类目市场 |
| **Temu 店铺查询** | `ShopRequest` | 店铺详情（粉丝/类型/托管类型） |
| **Temu vs Amazon** | 跨平台对比 | domain 1 vs 701 同关键词对比 |
