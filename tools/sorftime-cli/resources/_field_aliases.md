# Sorftime API 字段别名映射表

> 当你在 API 响应里找不到想要的字段时，先查这个表。不要直接判断"接口没这个数据"。

## 使用方式

```bash
# 方式 1: 直接查表（本文件）
# 方式 2: 用 sf-field-find.py 模糊搜索
python3 scripts/sf-field-find.py --search "你要找的关键词"
# 方式 3: 用 sf-field-find.py 查看接口实际返回的字段
python3 scripts/sf-field-find.py <Endpoint> --domain <N> --asin <test_asin>
```

## 产品相关（ProductRequest / ProductQuery）

| 你想找的 | 实际字段名 | 类型 | 说明 |
|---------|-----------|------|------|
| ASIN, asin | `Asin` | string | 产品标识 |
| title, 标题, 产品名 | `Title` | string | 产品标题 |
| price, 售价, 价格 | `SalesPrice` | number | 售价（当地货币单位） |
| monthly sales, 月销量 | `ListingSalesVolumeOfMonth` | number | 月销量 |
| 销量趋势, sales trend | `ListingSalesVolumeOfMonthTrend` | array | 月销量趋势数组 |
| ratings, reviews, 评论数, 评分 | `Ratings` | number | 评分数量 |
| stars, 星级 | `Star` | number | 星级（部分接口） |
| brand, 品牌 | `Brand` | string | 品牌名 |
| seller, 卖家 | `BuyboxSeller` | string | Buybox 卖家名 |
| FBA, 发货方式 | `IsFBA` | number | 1=FBA, 0=FBM |
| category, 类目, BSR类目 | `BsrCategory` | string | BSR 类目路径 |
| node id, 类目节点 | `NodeId` 或 `nodeId` | string | 类目节点 ID |
| sub-asin, 子体 | `VariationList` | array | 子体列表 |
| dimensions, 尺寸 | `Dimensions` | string | 产品尺寸 |
| weight, 重量 | `Weight` | string | 产品重量 |
| listing time, 上架时间 | `ListingTime` | string | 上架时间 |
| seller id, 卖家ID | `SellerId` | string | 卖家 ID |
| sales rank, 排名 | `SalesRank` | number | 销售排名 |

## 关键词相关（KeywordRequest / ASINRequestKeywordv2 / KeywordQuery）

| 你想找的 | 实际字段名 | 类型 | 说明 |
|---------|-----------|------|------|
| keyword, 关键词 | `Keyword` | string/object | 关键词文本（注意：ASINRequestKeywordv2 中 Keyword 是嵌套对象） |
| search volume, 搜索量 | `SearchVolume` | number | 搜索量 |
| share, 点击份额 | `ShowShare` | number | 点击份额百分比 |
| competition, 竞争度 | `competition` | number | 竞争度指标 |
| trend, 趋势 | `trend` | array | 关键词趋势 |
| related keywords, 相关词 | `KeywordExtends` | array | 关键词扩展（KeywordExtends 接口） |
| ABA ranking, ABA排名 | `ABARank` | number | ABA 排名 |

## 类目相关（CategoryRequest / CategoryTree / CategoryTrend）

| 你想找的 | 实际字段名 | 类型 | 说明 |
|---------|-----------|------|------|
| asin list, ASIN列表 | `asinList` | array | 类目下的 ASIN 列表 |
| product count, 产品数 | `ProductCount` | number | 类目下产品总数 |
| avg price, 均价 | `AvgPrice` | number | 类目均价 |
| products, 产品列表 | `Products` | array | 产品详情列表（注意大小写） |
| node id, 节点ID | `nodeId` | string | 类目节点 ID |
| node name, 节点名 | `nodeName` | string | 类目节点名称 |
| parent id, 父节点 | `parentId` | string | 父节点 ID |
| trend index, 趋势指标 | `trendIndex` | number | 趋势指标编号（0-39） |
| has children, 有子节点 | `hasChildren` | boolean | 是否有子类目 |

## 子体销量（AsinSalesVolume）

| 你想找的 | 实际字段名 | 类型 | 说明 |
|---------|-----------|------|------|
| date, 日期 | (数组元素[0]) | string | 日期 |
| sales, 销量 | (数组元素[1]) | number | 销量 |
| type, 类型 | (数组元素[2]) | string | 数据类型 |
| asin, 子体ASIN | (外部 key) | string | 每个子体的 ASIN 是外层 key |

## Shopee 特殊字段

| 你想找的 | 实际字段名 | 类型 | 说明 |
|---------|-----------|------|------|
| sale correction, 销量校正 | `saleIsCorrection` | number | 1=已校正(可信), 0=未校正 |
| shop id, 店铺ID | `shopId` | string | Shopee 店铺 ID |
| product id, 产品ID | `productId` | string | Shopee 产品 ID |

## Walmart 特殊字段

| 你想找的 | 实际字段名 | 类型 | 说明 |
|---------|-----------|------|------|
| product id, 产品ID | `productId` | string | Walmart 产品 ID |
| sales volume, 销量 | (ProductSalesVolume 返回) | — | 需解码 gzip+base64 |

## 监控相关（Monitoring 系列）

| 你想找的 | 实际字段名 | 类型 | 说明 |
|---------|-----------|------|------|
| task id, 任务ID | `taskId` | string | 监控任务 ID |
| schedule, 排期 | `scheduleList` | array | 排期列表 |
| status, 状态 | `status` 或 `Status` | number | 任务状态码 |
| period, 周期 | `period` | string | 监控周期表达式 |

## 通用返回字段

| 你想找的 | 实际字段名 | 类型 | 说明 |
|---------|-----------|------|------|
| code, 状态码 | `Code` 或 `code` | number | 0=成功, 非0=错误。注意大小写不一致 |
| message, 错误信息 | `Message` 或 `message` | string | 错误描述 |
| data, 数据 | `Data` 或 `data` | object/array | 业务数据 |
| request id, 请求ID | `RequestId` | string | 用于技术支持排查 |

## 常见大小写陷阱

同一响应中可能同时存在大小写变体：
- `Code` / `code` — 优先检查 `Code`（PascalCase），回退到 `code`
- `Data` / `data` — 优先检查 `Data`（PascalCase），回退到 `data`
- `Message` / `message` — 优先检查 `Message`（PascalCase），回退到 `message`

脚本 `_sf_lib.py` 中的 `check_response()` 和 `call_api()` 已自动处理这些差异。
使用 `sf-extract.py --summary` 获取标准化字段名（小写 camelCase），自动处理映射。
