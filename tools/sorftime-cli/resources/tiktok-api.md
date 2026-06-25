> 公共参考见 [`_common.md`](./_common.md)：CLI 调用模板、Domain 表、错误码、返回结构、限流约束。
> 数据类型定义见 [`tiktok-data-types.md`](./tiktok-data-types.md)。本文档只描述 TikTok 接口独有的参数与字段。

# TikTok API（14 个 endpoint）

> Domain：301 = US（美国），303 = MY（马来西亚），304 = PH（菲律宾），305 = VN（越南），306 = TH（泰国），307 = ID（印度尼西亚），309 = GB（英国），312 = JP（日本）
>
> **US 独有接口**：AuthorRequest、VideoRequest、VideoTagSearch 仅限 domain=301（美国站）可用。

**本文件接口**：CategoryTree、CategoryRequest、CategorySearchFromName、CategorySearch、CategoryTrend、ProductRequest、ProductSearchFromName、ProductTrendRequest、ProductSearch、ShopSearch、ShopRequest、AuthorRequest、VideoRequest、VideoTagSearch

---

## 一、类目市场

### 1. 类目树 (CategoryTree)
- **接口说明**: 返回 TikTok 类目树结构
- **消耗请求数**: 5 次
- **注意**: 返回数据很大（约 10MB+），建议设置较长超时时间
- **请求参数**: 无
- **使用示例**:
  ```bash
  # 获取 TikTok 美国站类目树
  sorftime api CategoryTree --domain 301

  # 获取 TikTok 日本站类目树
  sorftime api CategoryTree --domain 312
  ```
- **返回数据**: data 为 [CategoryTreeObject](./tiktok-data-types.md#categorytreeobject) 数组。

---

### 2. 类目市场 (CategoryRequest)
- **接口说明**: 查询类目市场下的 Best Seller 产品，最大支持 Top 300
- **消耗请求数**: 5 次（ProductCount > 100 时，每多 20 个产品多扣 1 request，向上取整）
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | NodeId | String | 是 | 需要查找的类目 Id（从 CategoryTree 接口获取） |
  | ProductCount | Integer | 否 | 默认 Top 100，最大 Top 300。> 100 时额外消耗 request |
- **使用示例**:
  ```bash
  # 获取类目 Top 100 Best Seller
  sorftime api CategoryRequest '{"NodeId": "601281"}' --domain 301

  # 获取类目 Top 300（消耗 6 Request）
  sorftime api CategoryRequest '{"NodeId": "601281", "ProductCount": 300}' --domain 301
  ```
- **返回数据**: data 为 [CategoryObject](./tiktok-data-types.md#categoryobject)。

---

### 3. 按名称搜类目 (CategorySearchFromName)
- **接口说明**: 按名称搜索 TikTok 平台中相关类目市场
- **消耗请求数**: 1 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | Name | String | 是 | 需要搜索的类目名词 |
- **使用示例**:
  ```bash
  sorftime api CategorySearchFromName '{"Name": "dress"}' --domain 301
  ```
- **返回数据**: data 为 `[{"NodeId":"...","categoryName":"..."}, ...]` JSON 数组，最多返回 5 个相关类目。

---

### 4. 类目搜索 (CategorySearch)
- **接口说明**: 多维度筛选类目市场，支持销量、价格、评论、垄断性、新品等 30+ 筛选条件
- **消耗请求数**: 5 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | Page | Integer | 否 | 分页，每页最多 100 个类目，默认 1（从 1 开始） |
  | NodeId | String | 否 | 限定搜索范围为指定类目和其下级类目 |
  | AvgReviewCountMin / Max | Integer | 否 | 平均评论数范围 |
  | AvgStarMin / Max | Number | 否 | 平均星级范围 |
  | SourceShopCountMin / Max | Integer | 否 | Top300 产品来源店铺数范围（越少说明店铺垄断性越高） |
  | Top10ProductMonthlySaleCountShareRatioMin / Max | Number | 否 | Top10 产品月销量占比范围（%，值越大说明产品销量垄断性越大） |
  | Top10SellerMonthlySaleCountShareRatioMin / Max | Number | 否 | Top10 卖家月销量占比范围（%，值越大说明卖家垄断性越大） |
  | Top10ProductWeeklySaleCountShareRatioMin / Max | Number | 否 | Top10 产品周销量占比范围（%） |
  | MonthlySaleCountMin / Max | Integer | 否 | Top300 月销量范围 |
  | MonthlySaleCountMoMMin / Max | Number | 否 | Top300 月销量环比范围（%） |
  | MonthlySaleAmountMin / Max | Number | 否 | Top300 月销额范围 |
  | MonthlySaleAmountMoMMin / Max | Number | 否 | Top300 月销额环比范围（%） |
  | CumulativeSaleCountMin / Max | Integer | 否 | Top300 累计销量范围 |
  | AvgPriceMin / Max | Number | 否 | 平均销售价范围 |
  | AvgPriceMoMMin / Max | Number | 否 | 平均销售价环比范围（%） |
  | NewProductCountMin / Max | Integer | 否 | 上架 3 个月内新产品数范围 |
  | NewProductMonthlySaleCountMin / Max | Integer | 否 | 上架 3 个月内新产品月销量范围 |
  | NewProductMonthlySaleAmountMin / Max | Number | 否 | 上架 3 个月内新产品月销额范围 |
  | NewProductMonthlySaleCountShareRatioMin / Max | Number | 否 | 上架 3 个月内新产品月销量占比范围（%） |
- **使用示例**:
  ```bash
  # 搜索月销量在1000-100000之间的类目
  sorftime api CategorySearch '{"MonthlySaleCountMin": 1000, "MonthlySaleCountMax": 100000}' --domain 301

  # 搜索平均星级4.0以上、新产品月销量占比10-30%的类目
  sorftime api CategorySearch '{"AvgStarMin": 4.0, "NewProductMonthlySaleCountShareRatioMin": 10, "NewProductMonthlySaleCountShareRatioMax": 30}' --domain 301
  ```
- **返回数据**: data 为 [CategoryListObject](./tiktok-data-types.md#categorylistobject)。

---

### 5. 类目历史趋势 (CategoryTrend)
- **接口说明**: 查询类目市场历史趋势（34 种趋势指数：月销量、月销额、平均价格、评价星级等）
- **消耗请求数**: 2 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | NodeId | String | 是 | 需要查找的 NodeId |
  | TrendIndex | Integer | 是 | 趋势类型（0-33，见下表） |
- **TrendIndex 映射表**:
  | 值 | 趋势类型 | 值 | 趋势类型 |
  |----|---------|----|---------|
  | 0 | 月销量趋势 | 1 | 月销量环比趋势 |
  | 2 | 月销额趋势 | 3 | 月销额环比趋势 |
  | 4 | 周销量趋势 | 5 | 周销量环比趋势 |
  | 6 | 周销额趋势 | 7 | 周销额环比趋势 |
  | 8 | 累计销量趋势 | 9 | 平均销售价趋势 |
  | 10 | 平均销售价环比趋势 | 11 | 中位数销售价趋势 |
  | 12 | 中位数销售价环比趋势 | 13 | 平均评论数趋势 |
  | 14 | 平均星级趋势 | 15 | Top10 产品月销量占比趋势 |
  | 16 | Top10 产品周销量占比趋势 | 17 | Top10 卖家月销量占比趋势 |
  | 18 | Top10 卖家周销量占比趋势 | 19 | 上线 3 个月内产品数量趋势 |
  | 20 | 上线 3 个月内产品月销量趋势 | 21 | 上线 3 个月内产品月销额趋势 |
  | 22 | 上线 3 个月内产品平均价格趋势 | 23 | 上线 3 个月内产品月销量占比趋势 |
  | 24 | 上线 3 个月内产品平均星级趋势 | 25 | 上线 3 个月内产品平均评论数趋势 |
  | 26 | 上线 6 个月内产品数量趋势 | 27 | 上线 6 个月内产品月销量趋势 |
  | 28 | 上线 6 个月内产品月销额趋势 | 29 | 上线 6 个月内产品平均价格趋势 |
  | 30 | 上线 6 个月内产品月销量占比趋势 | 31 | 上线 6 个月内产品平均星级趋势 |
  | 32 | 上线 6 个月内产品平均评论数趋势 | 33 | 平均子体数趋势 |
- **使用示例**:
  ```bash
  # 查询类目月销量趋势
  sorftime api CategoryTrend '{"NodeId": "601281", "TrendIndex": 0}' --domain 301

  # 查询类目平均星级趋势
  sorftime api CategoryTrend '{"NodeId": "601281", "TrendIndex": 14}' --domain 301
  ```
- **返回数据**: data 为 String 数组，格式为 `[日期1, 值1, 日期2, 值2, ...]`。偶数下标为日期（如 20201001），奇数下标为对应数据。百分比趋势单位为百分比（如 50% 返回 50）。

---

## 二、产品

### 6. 产品详情 (ProductRequest)
- **接口说明**: 查询产品详情
- **消耗请求数**: 1 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | ProductId | String | 是 | 需要查询的产品 Id |
- **使用示例**:
  ```bash
  sorftime api ProductRequest '{"ProductId": "1729508370969629931"}' --domain 301
  ```
- **返回数据**: data 为 [ProductSummeryObject](./tiktok-data-types.md#productsummeryobject)。

> **字段命名提示**（TikTok vs Amazon 差异）：
> - TikTok 用 `ProductId` 而非 Amazon 的 `asin`
> - 月销量 → `MonthlySaleCount`（Amazon 是 `ListingSalesVolumeOfMonth`）
> - 周销量 → `WeeklySaleCount`（TikTok 特有维度）
> - 累计销量 → `CumulativeSaleCount`
> - 价格 → `Price`（Amazon 是 `SalesPrice`）
> - 评论数 → `ReviewCount`（Amazon 是 `RatingsCount`）
> - 带货达人数 → `AuthorCount`（仅 US 站有数据，TikTok 特有）
> - 带货视频数 → `VideoCount`（仅 US 站有数据，TikTok 特有）
> - 发货地 → `Location`（TikTok 特有）
> - 店铺类型 → `ShopType`（官方店铺/金星卖家/银星卖家/普通卖家）

---

### 7. 按名称搜产品 (ProductSearchFromName)
- **接口说明**: 按名称搜索 TikTok 上相关产品
- **消耗请求数**: 5 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | Name | String | 是 | 需要搜索的产品名词 |
  | Page | Integer | 否 | 分页，每页最多 100 个产品，默认 1（从 1 开始） |
- **使用示例**:
  ```bash
  sorftime api ProductSearchFromName '{"Name": "summer dress"}' --domain 301
  ```
- **返回数据**: data 为 [ProductSummeryObject](./tiktok-data-types.md#productsummeryobject) 数组。

---

### 8. 产品历史趋势 (ProductTrendRequest)
- **接口说明**: 查询产品历史趋势数据（销量、累计销量、销售额、平均价格、评论数、星级、新增带货视频数、新增带货达人数）
- **消耗请求数**: 5 次（Type=2 按月查）/ 10 次（Type=1 按周查）
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | ProductId | String | 是 | 需要查询的产品 Id |
  | Type | Integer | 否 | 1=按周查（10 Request），2=按月查（5 Request，默认） |
- **使用示例**:
  ```bash
  # 按月查趋势（5 Request）
  sorftime api ProductTrendRequest '{"ProductId": "1729508370969629931"}' --domain 301

  # 按周查趋势（10 Request，更细粒度）
  sorftime api ProductTrendRequest '{"ProductId": "1729508370969629931", "Type": 1}' --domain 301
  ```
- **返回数据**: data 为 [ProductTrendObject](./tiktok-data-types.md#producttrendobject)。

---

### 9. 产品搜索 (ProductSearch)
- **接口说明**: 多维度筛选产品，支持类目、品牌、卖家、发货地、店铺类型、带货达人/视频数等 24 个筛选条件
- **消耗请求数**: 5 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | Page | Integer | 否 | 分页，每页最多 100 个产品，默认 1（从 1 开始） |
  | ProductId | String | 否 | 基于 ProductId 查询同类产品 |
  | NodeId | String | 否 | 限定搜索范围为指定类目和其下级类目 |
  | Brand | String | 否 | 查询品牌热销产品 |
  | SellerName | String | 否 | 基于卖家名称查询热销产品 |
  | SellerId | String | 否 | 基于卖家 SellerId 查询热销产品 |
  | PriceMin / Max | Number | 否 | 销售价范围 |
  | MonthSaleCountMin / Max | Integer | 否 | 月销量范围 |
  | WeeklySaleCountMin / Max | Integer | 否 | 周销量范围 |
  | ExposureTimeMin / Max | String | 否 | 产品曝光时间范围（yyyy-MM-dd） |
  | StarMin / Max | Number | 否 | 星级范围 |
  | ReviewCountMin / Max | Integer | 否 | 评论数范围 |
  | VariationCountMin / Max | Integer | 否 | 子体数范围 |
  | ShipLocation | Integer | 否 | 发货地：1=本土，2=海外 |
  | ShopType | Integer | 否 | 店铺类型：1=金星卖家，2=银星卖家，3=官方店铺，4=普通卖家 |
  | AuthorCountCountMin / Max | Integer | 否 | 带货达人数范围（仅 US 站有数据） |
  | VideoCountCountMin / Max | Integer | 否 | 带货视频数范围（仅 US 站有数据） |
- **使用示例**:
  ```bash
  # 搜索本土发货、月销量500以上、4星以上的产品
  sorftime api ProductSearch '{"ShipLocation": 1, "MonthSaleCountMin": 500, "StarMin": 4.0}' --domain 301

  # 搜索官方店铺、带货达人数10以上的产品
  sorftime api ProductSearch '{"ShopType": 3, "AuthorCountCountMin": 10}' --domain 301
  ```
- **返回数据**: data 为 [ProductSummeryObject](./tiktok-data-types.md#productsummeryobject) 数组。

---

## 三、卖家

### 10. 卖家搜索 (ShopSearch)
- **接口说明**: 多维度筛选卖家，支持产品数、销量、评分、粉丝数、店铺类型等条件
- **消耗请求数**: 5 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | Page | Integer | 否 | 分页，每页最多 100 个卖家，默认 1（从 1 开始） |
  | NodeId | String | 否 | 基于类目查询（不限为细分类目） |
  | SellerProductCountMin / Max | Integer | 否 | 卖家产品数范围 |
  | SellerCumulativeSaleCountMin / Max | Integer | 否 | 卖家累计销量范围 |
  | SellerReviewCountMin / Max | Integer | 否 | 卖家评论数范围 |
  | ProductCountMin / Max | Integer | 否 | 卖家卖入细分类目 Top300 的产品数范围 |
  | WeeklySaleCountMin / Max | Integer | 否 | 卖家卖入细分类目 Top300 的周销量范围 |
  | WeeklySaleAmountMin / Max | Number | 否 | 卖家卖入细分类目 Top300 的周销额范围 |
  | MonthlySaleCountMin / Max | Integer | 否 | 卖家卖入细分类目 Top300 的月销量范围 |
  | MonthlySaleAmountMin / Max | Number | 否 | 卖家卖入细分类目 Top300 的月销额范围 |
  | StarMin / Max | Number | 否 | 卖家评分范围 |
  | ShopType | String | 否 | 店铺类型（如"官方店铺"） |
  | FansCountMin / Max | Integer | 否 | 粉丝数范围 |
- **使用示例**:
  ```bash
  # 搜索粉丝数1000以上、评分4.0以上的卖家
  sorftime api ShopSearch '{"FansCountMin": 1000, "StarMin": 4.0}' --domain 301

  # 搜索指定类目下的官方店铺
  sorftime api ShopSearch '{"NodeId": "601281", "ShopType": "官方店铺"}' --domain 301
  ```
- **返回数据**: data 为 [ShopObject](./tiktok-data-types.md#shopobject) 数组。

---

### 11. 卖家查询 (ShopRequest)
- **接口说明**: 查询店铺详情
- **消耗请求数**: 1 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | ShopId | String | 是 | 需要查询的店铺 Id |
- **使用示例**:
  ```bash
  sorftime api ShopRequest '{"ShopId": "7495830785034323995"}' --domain 301
  ```
- **返回数据**: data 为 [ShopObject](./tiktok-data-types.md#shopobject)。

---

## 四、达人（仅 US 站）

### 12. 达人查询 (AuthorRequest)
- **接口说明**: 查询带货达人详情
- **消耗请求数**: 1 次
- **限制**: **仅限 domain=301（美国站）**
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | AuthorId | String | 是 | 需要查询的达人 Id |
- **使用示例**:
  ```bash
  sorftime api AuthorRequest '{"AuthorId": "diegolinkk"}' --domain 301
  ```
- **返回数据**: data 为 [AuthorObject](./tiktok-data-types.md#authorobject)。

---

## 五、视频（仅 US 站）

### 13. 视频查询 (VideoRequest)
- **接口说明**: 查询 TikTok 视频详情，同步返回视频、达人数据、及其带货产品 Id
- **消耗请求数**: 1 次
- **限制**: **仅限 domain=301（美国站）**
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | VideoId | String | 是 | 需要查询的视频 Id |
- **使用示例**:
  ```bash
  sorftime api VideoRequest '{"VideoId": "123456789"}' --domain 301
  ```
- **返回数据**: data 为 [VideoObject](./tiktok-data-types.md#videoobject)。

---

### 14. 视频标签搜索 (VideoTagSearch)
- **接口说明**: 基于带该标签的视频统计，可用于分析热门视频、新标签、相关播放量和带货产品数
- **消耗请求数**: 5 次
- **限制**: **仅限 domain=301（美国站）**
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | TagName | String | 是 | 需要查询的标签名称 |
  | Page | Integer | 否 | 分页，每页最多 100 个标签，默认 1（从 1 开始） |
- **使用示例**:
  ```bash
  sorftime api VideoTagSearch '{"TagName": "#SummerFashion"}' --domain 301
  ```
- **返回数据**: data 为 [TagObject](./tiktok-data-types.md#tagobject) 数组。
