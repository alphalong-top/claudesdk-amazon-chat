> 公共参考见 [`_common.md`](./_common.md)：CLI 调用模板、Domain 表（Shopee 201-208）、错误码、返回结构、Shopee gzip+base64 解码说明、限流约束。
> 数据类型定义见 [`shopee-data-types.md`](./shopee-data-types.md)。本文档只描述 Shopee 接口独有的参数与字段。

# Shopee 接口（13 个）

**本文件接口**：CategoryTree、CategorySearchFromName、CategoryRequest、CategoryTrend、ProductRequest、ProductSearchFromName、ProductTrend、ProductSearch、ShopRequest、KeywordQuery、KeywordSearch、KeywordRelationResults、FavoriteKeyword、ChangeFavoriteKeyword、GetFavoriteKeyword

---

### 一、类目市场

#### 1. 类目树 (CategoryTree)
- **接口说明**: 返回 Shopee 全量类目树结构
- **消耗请求数**: 5 次
- **注意**: 返回数据很大（约 10MB+），建议设置较长超时时间
- **请求参数**: 无
- **使用示例**:
  ```bash
  # Shopee 越南站类目树
  sorftime api CategoryTree --domain 201
  ```
- **返回数据**: data 为 [CategoryTreeObject](./shopee-data-types.md#categorytreeobject) 数组。

---

#### 2. 按名称搜类目 (CategorySearchFromName)
- **接口说明**: 使用自然语言名称搜索 Shopee 相关类目市场
- **消耗请求数**: 1 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | Name | String | 是 | 需要搜索的类目名词 |
- **使用示例**:
  ```bash
  sorftime api CategorySearchFromName '{"Name": "dress"}' --domain 201
  ```
- **返回数据**: data 为 JSON 字符串，解析后为 `[{"NodeId":"...","CategoryName":"..."}, ...]` 数组，最多返回 5 个相关类目。

---

#### 3. 类目市场 (CategoryRequest)
- **接口说明**: 查询类目 Best Seller Top 500 产品数据
- **消耗请求数**: 10 次
- **注意**:
  - 数据范围：Best Seller Top 500
  - 仅细分类目支持历史回看，非细分类目始终返回当前数据
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | NodeId | String | 是 | 需要查找的类目 Id（从 CategoryTree 获取） |
  | QueryDate | String | 否 | 格式 yyyy-MM-dd，查询历史（指定日期所处自然周）榜单数据 |
- **历史回看说明**:
  - 例如：2025-03-10，表示查询 2025-03-10 ~ 2025-03-16 自然周的数据
  - 仅细分类目支持，非细分类目时此参数无效
- **使用示例**:
  ```bash
  # 查询当前 Best Seller 数据
  sorftime api CategoryRequest '{"NodeId": "11035813"}' --domain 201

  # 查询历史数据（2025-03-10 所在自然周）
  sorftime api CategoryRequest '{"NodeId": "11035813", "QueryDate": "2025-03-10"}' --domain 201
  ```
- **返回数据**: data 为 [CategoryObject](./shopee-data-types.md#categoryobject)，其中 `data.Products` 为 [ProductSummeryObject](./shopee-data-types.md#productsummeryobject) 数组。

---

#### 4. 类目历史趋势 (CategoryTrend)
- **接口说明**: 查询该类目市场历史趋势，支持 77 种趋势类型（0-76）
- **消耗请求数**: 2 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | NodeId | String | 是 | 需要查找的 NodeId |
  | TrendIndex | Integer | 是 | 趋势类型编号（见下表） |
- **TrendIndex 映射表**:
  | 值 | 趋势类型 | 值 | 趋势类型 |
  |----|---------|----|---------|
  | 0 | 月销量趋势 | 1 | 月销额趋势 |
  | 2 | 平均价格趋势 | 3 | 平均评价数趋势 |
  | 4 | 平均星级趋势 | 5 | 卖家数量趋势 |
  | 6 | 平均变体数趋势 | 7 | 品牌数量趋势 |
  | 8 | 旗舰店铺数趋势 | 9 | 旗舰店铺占比趋势 |
  | 10 | 旗舰店铺月销量趋势 | 11 | 旗舰店铺月销量占比趋势 |
  | 12 | 优选店铺数趋势 | 13 | 优选店铺占比趋势 |
  | 14 | 优选店铺月销量趋势 | 15 | 优选店铺月销量占比趋势 |
  | 16 | 普通店铺数趋势 | 17 | 普通店铺占比趋势 |
  | 18 | 普通店铺月销量趋势 | 19 | 普通店铺月销量占比趋势 |
  | 20 | 上架 1 个月产品数量趋势 | 21 | 上架 1 个月内产品数量占比趋势 |
  | 22 | 上架 1 个月产品销量趋势 | 23 | 上架 1 个月产品销量占比趋势 |
  | 24 | 上架 1 个月产品销额趋势 | 25 | 上架 1 个月产品销额占比趋势 |
  | 26 | 上架 1 个月内产品平均星级趋势 | 27 | 上架 1 个月内产品平均评价数量趋势 |
  | 28 | 上架 1 个月产品平均价格趋势 | 29 | 上架 3 个月产品数量趋势 |
  | 30 | 上架 3 个月内产品数量占比趋势 | 31 | 上架 3 个月产品销量趋势 |
  | 32 | 上架 3 个月产品销量占比趋势 | 33 | 上架 3 个月产品销额趋势 |
  | 34 | 上架 3 个月产品销额占比趋势 | 35 | 上架 3 个月内产品平均星级趋势 |
  | 36 | 上架 3 个月内产品平均评价数量趋势 | 37 | 上架 3 个月产品平均价格趋势 |
  | 38 | 上架 6 个月产品数量趋势 | 39 | 上架 6 个月产品数量占比趋势 |
  | 40 | 上架 6 个月产品销量趋势 | 41 | 上架 6 个月产品销量占比趋势 |
  | 42 | 上架 6 个月产品销额趋势 | 43 | 上架 6 个月产品销额占比趋势 |
  | 44 | 上架 6 个月内产品平均星级趋势 | 45 | 上架 6 个月内产品平均评价数量趋势 |
  | 46 | 上架 6 个月产品平均价格趋势 | 47 | 上架 12 个月产品数量趋势 |
  | 48 | 上架 12 个月内产品数量占比趋势 | 49 | 上架 12 个月产品销量趋势 |
  | 50 | 上架 12 个月产品销量占比趋势 | 51 | 上架 12 个月产品销额趋势 |
  | 52 | 上架 12 个月产品销额占比趋势 | 53 | 上架 12 个月内产品平均星级趋势 |
  | 54 | 上架 12 个月内产品平均评价数量趋势 | 55 | 上架 12 个月产品平均价格趋势 |
  | 56 | 上架 24 个月产品数量趋势 | 57 | 上架 24 个月内产品数量占比趋势 |
  | 58 | 上架 24 个月产品销量趋势 | 59 | 上架 24 个月产品销量占比趋势 |
  | 60 | 上架 24 个月产品销额趋势 | 61 | 上架 24 个月产品销额占比趋势 |
  | 62 | 上架 24 个月内产品平均星级趋势 | 63 | 上架 24 个月内产品平均评价数量趋势 |
  | 64 | 上架 24 个月产品平均价格趋势 | 65 | 前 3 产品销量占比趋势 |
  | 66 | 前 3 产品销额占比趋势 | 67 | 前 3 卖家销量占比趋势 |
  | 68 | 前 3 卖家销额占比趋势 | 69 | 前 5 产品销量占比趋势 |
  | 70 | 前 5 产品销额占比趋势 | 71 | 前 5 卖家销量占比趋势 |
  | 72 | 前 5 卖家销额占比趋势 | 73 | 前 10 产品销量占比趋势 |
  | 74 | 前 10 产品销额占比趋势 | 75 | 前 10 卖家销量占比趋势 |
  | 76 | 前 10 卖家销额占比趋势 | | |
- **使用示例**:
  ```bash
  # 查询类目月销量趋势
  sorftime api CategoryTrend '{"NodeId": "11035813", "TrendIndex": 0}' --domain 201

  # 查询旗舰店铺月销量占比趋势
  sorftime api CategoryTrend '{"NodeId": "11035813", "TrendIndex": 11}' --domain 201
  ```
- **返回数据**: data 为 String 数组，格式为 `[月份1, 值1, 月份2, 值2, ...]`。偶数下标为月份（如 202010），奇数下标为对应数据。百分比趋势单位为百分比（如 50% 返回 50）。数据范围为近 2 年 Top 500 类目市场趋势。

---

### 二、产品类接口

#### 5. 产品详情 (ProductRequest)
- **接口说明**: 查询单个产品的详细信息
- **消耗请求数**: 1 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | ProductId | String | 是 | 需要查询的产品 Id |
- **使用示例**:
  ```bash
  sorftime api ProductRequest '{"ProductId": "21584486278"}' --domain 201
  ```
- **返回数据**: data 为 [ProductSummeryObject](./shopee-data-types.md#productsummeryobject)。

---

#### 6. 按名称搜产品 (ProductSearchFromName)
- **接口说明**: 使用自然语言名称搜索 Shopee 相关产品
- **消耗请求数**: 1 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | Name | String | 是 | 需要搜索的产品名词 |
- **使用示例**:
  ```bash
  sorftime api ProductSearchFromName '{"Name": "summer dress"}' --domain 201
  ```
- **返回数据**: data 为 [ProductSummeryObject](./shopee-data-types.md#productsummeryobject) 数组，最多返回 200 个相关产品。

---

#### 7. 产品历史趋势 (ProductTrend)
- **接口说明**: 查询产品历史趋势数据（销量、价格、评论等）
- **消耗请求数**: 2 次
- **注意**: 当 ProductRequest 返回 `SaleIsCorrection=true` 时，建议调用此接口重新拉取趋势数据
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | ProductId | String | 是 | 需要查询的产品 Id |
- **使用示例**:
  ```bash
  sorftime api ProductTrend '{"ProductId": "21584486278"}' --domain 201
  ```
- **返回数据**: data 为 [ProductTrendObject](./shopee-data-types.md#producttrendobject)。

---

#### 8. 产品搜索 (ProductSearch)
- **接口说明**: 多维度查询产品，支持价格、销量、星级、店铺类型等筛选，支持回看历史数据
- **消耗请求数**: 5 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | QueryWeek | String | 否 | 回看历史产品数据，格式：yyyyMM+第几周（如 202501 表示 2025 年第 1 周）。不指定时查实时数据，小于当月月份时为回看数据 |
  | Page | Integer | 否 | 分页查询，每页最多 100 个产品，默认 1（从 1 开始） |
  | ProductId | String | 否 | 基于 ProductId 查询同类产品（不只查询这个产品） |
  | NodeId | String | 否 | 基于类目查询（不限为细分类目） |
  | PriceRangeMin | Number | 否 | 限定销售价最小值 |
  | PriceRangeMax | Number | 否 | 限定销售价最大值 |
  | MonthSalesVolumeRangeMin | Integer | 否 | 限定月销量最小值 |
  | MonthSalesVolumeRangeMax | Integer | 否 | 限定月销量最大值 |
  | OnlineDateRangeMin | String | 否 | 限定上架时间起始时间（yyyy-MM-dd） |
  | OnlineDateRangeMax | String | 否 | 限定上架时间截止时间（yyyy-MM-dd） |
  | StarRangeMin | Number | 否 | 限定星级最小值 |
  | StarRangeMax | Number | 否 | 限定星级最大值 |
  | CommentCountRangeMin | Integer | 否 | 限定评论数最小值 |
  | CommentCountRangeMax | Integer | 否 | 限定评论数最大值 |
  | VariationCountRangeMin | Integer | 否 | 限定子体数最小值 |
  | VariationCountRangeMax | Integer | 否 | 限定子体数最大值 |
  | ShopLocation | Integer | 否 | 卖家来源：1=本土店，2=跨境店 |
  | ShopType | Integer | 否 | 店铺类型：1=普通店，2=优选店，3=旗舰店 |
- **使用示例**:
  ```bash
  # 搜索本土店、月销量500以上、4星以上的产品
  sorftime api ProductSearch '{"ShopLocation": 1, "MonthSalesVolumeRangeMin": 500, "StarRangeMin": 4.0}' --domain 201

  # 搜索指定类目、价格20-50的产品
  sorftime api ProductSearch '{"NodeId": "11035813", "PriceRangeMin": 20, "PriceRangeMax": 50}' --domain 201
  ```
- **返回数据**: data 为 [ProductArrayObject](./shopee-data-types.md#productarrayobject)，包含 `Page`、`PageCount`、`Products`（[ProductItemObject](./shopee-data-types.md#productitemobject) 数组）。

---

### 三、店铺类接口

#### 9. 店铺查询 (ShopRequest)
- **接口说明**: 查询店铺的详细信息和运营数据
- **消耗请求数**: 5 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | ShopId | String | 是 | 需要查询的店铺 Id |
- **使用示例**:
  ```bash
  sorftime api ShopRequest '{"ShopId": "123456"}' --domain 201
  ```
- **返回数据**: data 为 [ShopObject](./shopee-data-types.md#shopobject)。

---

### 四、关键词类接口

#### 10. 关键词查询 (KeywordQuery)
- **接口说明**: 查询当前热搜关键词清单
- **消耗请求数**: 5 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | Pattern | Object | 否 | 查询模式，见 [KeywordQueryPatternObject](./shopee-data-types.md#keywordquerypatternobject) |
  | Page | Integer | 否 | 查询第几页数据，默认 1 |
  | PageSize | Integer | 否 | 每页条数，最小 20，默认 20，最大 200 |
- **使用示例**:
  ```bash
  # 查询热搜关键词（默认）
  sorftime api KeywordQuery --domain 201

  # 查询排名1-5000的关键词
  sorftime api KeywordQuery '{"Pattern": {"Keyword": "", "RankCondition": ["1", "5000"]}, "PageSize": 100}' --domain 201
  ```
- **返回数据**: data 为 [KeywordSummeryObject](./shopee-data-types.md#keywordsummeryobject) 数组。

---

#### 11. 关键词搜索 (KeywordSearch)
- **接口说明**: 当前热搜关键词清单，支持按排名和搜索量筛选
- **消耗请求数**: 5 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | Keyword | String | 否 | 查询的关键词 |
  | RankMin | Integer | 否 | 最小月排名 |
  | RankMax | Integer | 否 | 最大月排名 |
  | SearchVolumeMin | Integer | 否 | 最小月搜索量 |
  | SearchVolumeMax | Integer | 否 | 最大月搜索量 |
  | Page | Integer | 否 | 查询第几页数据，默认 1 |
  | PageSize | Integer | 否 | 每页条数，最小 20，默认 20，最大 200 |
- **使用示例**:
  ```bash
  # 搜索包含 "summer dress" 的关键词
  sorftime api KeywordSearch '{"Keyword": "summer dress"}' --domain 201

  # 搜索排名前1000、搜索量5000以上的关键词
  sorftime api KeywordSearch '{"RankMax": 1000, "SearchVolumeMin": 5000}' --domain 201
  ```
- **返回数据**: data 为 [KeywordSummeryObject](./shopee-data-types.md#keywordsummeryobject) 数组。

---

#### 12. 关键词关联产品 (KeywordRelationResults)
- **接口说明**: 查询关键词相关产品（向量化匹配）
- **消耗请求数**: 5 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | Keyword | String | 是 | 关键词 |
  | Page | Integer | 否 | 查询第几页数据，默认 1 |
  | PageSize | Integer | 否 | 每页条数，最小 20，默认 20，最大 200 |
- **使用示例**:
  ```bash
  sorftime api KeywordRelationResults '{"Keyword": "summer dress", "PageSize": 50}' --domain 201
  ```
- **返回数据**: data 为 [ProductRelatedObject](./shopee-data-types.md#productrelatedobject) 数组。

---

#### 13. 添加关键词到词库 (FavoriteKeyword)
- **接口说明**: 添加关键词到我的关键词词库（不限为热搜关键词）。注：API 的词库和 Sorftime 专业版的收藏夹不互通。
- **消耗请求数**: 1 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | Keyword | String | 是 | 需要收藏的词（不限为热搜关键词） |
  | Dict | String | 否 | 指定收藏夹。如果收藏夹不存在则新建。相同收藏夹下关键词不能重复。不指定时添加到「未分类」收藏夹 |
- **使用示例**:
  ```bash
  # 添加到默认收藏夹（未分类）
  sorftime api FavoriteKeyword '{"Keyword": "summer dress"}' --domain 201

  # 添加到指定收藏夹
  sorftime api FavoriteKeyword '{"Keyword": "summer dress", "Dict": "女装词库"}' --domain 201
  ```
- **返回数据**: data 为 String，`0`=收藏成功，`1`=已存在无需重复收藏，`9`=收藏失败。

---

#### 14. 移动/删除词库关键词 (ChangeFavoriteKeyword)
- **接口说明**: 移动关键词到指定收藏夹或删除关键词。注：单个收藏夹最多只能收藏 2000 个关键词。
- **消耗请求数**: 0 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | Keyword | String | 是 | 已收藏的词 |
  | Dict | String | 否 | 指定收藏夹。不指定时操作「未分类」收藏夹下的词 |
  | Command | String | 是 | `del`=删除词；`move=<文件夹名称>`=移动到文件夹（不存在则新建） |
- **使用示例**:
  ```bash
  # 删除关键词
  sorftime api ChangeFavoriteKeyword '{"Keyword": "summer dress", "Command": "del"}' --domain 201

  # 移动关键词到指定收藏夹
  sorftime api ChangeFavoriteKeyword '{"Keyword": "summer dress", "Command": "move=女装词库"}' --domain 201
  ```
- **返回数据**: data 为 String，`0`=操作成功，`9`=词未添加收藏。

---

#### 15. 查询词库关键词 (GetFavoriteKeyword)
- **接口说明**: 查询词库。注：API 的词库和 Sorftime 专业版的收藏夹不互通。
- **消耗请求数**: 1 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | Command | String | 是 | `Dict=<文件夹名称>`=查询指定文件夹下的词；`all`=查询全部词；`Dict`=查询文件夹列表 |
  | Page | Integer | 否 | 分页查询，默认从 1 开始，每页最多 100 条 |
- **使用示例**:
  ```bash
  # 查询文件夹列表
  sorftime api GetFavoriteKeyword '{"Command": "Dict"}' --domain 201

  # 查询指定文件夹下的关键词
  sorftime api GetFavoriteKeyword '{"Command": "Dict=女装词库"}' --domain 201

  # 查询全部关键词
  sorftime api GetFavoriteKeyword '{"Command": "all"}' --domain 201
  ```
- **返回数据**: data 为 String 数组，词列表或文件夹名列表，JSON 格式：`["kw1","kw2",...]`。

---

## 注意事项

1. **请求频率**: 最高 10 次/秒，建议批量查询时控制速度
2. **账户配置**: 所有接口默认使用当前活跃 profile 的 Account-SK
3. **数据解码**: Shopee 接口返回 gzip+base64 编码数据，CLI 会自动解码解压
4. **销量校准**: 当 ProductRequest 返回 `SaleIsCorrection=true` 时，表示销量已校准，建议调用 ProductTrend 重新拉取趋势数据
