> 公共参考见 [`_common.md`](./_common.md)：CLI 调用模板、Domain 表、错误码、返回结构、限流约束。
> 数据类型定义见 [`temu-data-types.md`](./temu-data-types.md)。本文档只描述 Temu 接口独有的参数与字段。

# Temu API（9 个 endpoint）

> Domain：701 = US（美国），705 = EU（欧洲）

**本文件接口**：CategoryTree、CategoryRequest、CategorySearchFromName、CategorySearch、ProductRequest、ProductSearchFromName、ProductTrendRequest、ProductSearch、ShopRequest

> **关键词模块不做** — Temu 文档中关键词部分标注"关键词----不做"，不提供关键词相关接口。

---

## 一、类目市场

### 1. 类目树 (CategoryTree)
- **接口说明**: 返回 Temu 类目树结构
- **消耗请求数**: 5 次
- **注意**: 返回数据很大（约 10MB+），建议设置较长超时时间
- **请求参数**: 无
- **使用示例**:
  ```bash
  # 获取 Temu 美国站类目树
  sorftime api CategoryTree --domain 701

  # 获取 Temu 欧洲站类目树
  sorftime api CategoryTree --domain 705
  ```
- **返回数据**: data 为 [CategoryTreeObject](./temu-data-types.md#categorytreeobject) 数组。

---

### 2. 类目市场 (CategoryRequest)
- **接口说明**: 查询类目市场下的 Best Seller Top 100 产品
- **消耗请求数**: 5 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | NodeId | String | 是 | 需要查找的类目 Id（从 CategoryTree 接口获取） |
- **使用示例**:
  ```bash
  sorftime api CategoryRequest '{"NodeId": "1001"}' --domain 701
  ```
- **返回数据**: data 为 [CategoryObject](./temu-data-types.md#categoryobject)。

---

### 3. 按名称搜类目 (CategorySearchFromName)
- **接口说明**: 按名称搜索 Temu 平台中相关类目市场
- **消耗请求数**: 1 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | Name | String | 是 | 需要搜索的类目名，支持模糊匹配 |
- **使用示例**:
  ```bash
  sorftime api CategorySearchFromName '{"Name": "bluetooth earphones"}' --domain 701
  ```
- **返回数据**: data 为 `[{"NodeId":"...","CategoryName":"..."}, ...]` JSON 数组，最多返回 5 个相关类目。

---

### 4. 类目搜索 (CategorySearch)
- **接口说明**: 多维度筛选类目市场，支持销量、价格、评论、卖家数等条件筛选
- **消耗请求数**: 5 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | Page | Integer | 否 | 分页，每页最多 100 个类目，默认 1（从 1 开始） |
  | NodeId | String | 否 | 限定搜索范围为指定类目和其下级类目 |
  | SaleCountMin / SaleCountMax | Integer | 否 | Top100 产品类目月销量范围 |
  | SaleCountShareRatioMin / ShareRatioMax | Number | 否 | Top100 产品在 Top600 中的月销量占比范围（%） |
  | SaleCountMOMMin / MOMMax | Number | 否 | Top100 产品月销量环比范围（%） |
  | SaleAmountMin / SaleAmountMax | Number | 否 | Top100 产品月销售额范围 |
  | PriceMin / PriceMax | Number | 否 | Top100 产品销售价范围 |
  | AvgReviewCountMin / Max | Number | 否 | Top100 产品平均评论数范围 |
  | AvgStarMin / Max | Number | 否 | Top100 产品平均星级范围 |
  | SellerCountMin / Max | Integer | 否 | Top100 产品卖家数范围 |
  | BrandCountMin / Max | Integer | 否 | Top100 产品品牌数范围 |
  | Top10ProductSaleCountShareRatioMin / Max | Number | 否 | Top10 产品在 Top100 中的销量占比范围（%） |
  | Top10SellerSaleCountShareRatioMin / Max | Number | 否 | Top10 卖家销量占比范围（%） |
  | SemiManagedShopCountMin / Max | Integer | 否 | 半托管店铺数范围 |
  | SemiManagedShopSaleCountMin / Max | Integer | 否 | 半托管店铺月销量范围 |
  | SemiManagedShopCumulativeSaleCountMin / Max | Integer | 否 | 半托管店铺累计销量范围 |
  | StarSellerCountMin / Max | Integer | 否 | 明星卖家数范围 |
  | StarSellerMonthlySaleCountMin / Max | Integer | 否 | 明星卖家月销量范围 |
  | NewProductCountMin / Max | Integer | 否 | 上线 30 天内新品数量范围 |
  | NewProductSaleCountMin / Max | Integer | 否 | 新品月销量范围 |
  | NewProductSaleCountShareRatioMin / Max | Number | 否 | 新品月销量在 Top600 中的占比范围（%） |
- **使用示例**:
  ```bash
  # 搜索月销量在10000-250000之间的类目
  sorftime api CategorySearch '{"SaleCountMin": 10000, "SaleCountMax": 250000}' --domain 701

  # 搜索指定类目下的市场，平均星级4.0-4.9
  sorftime api CategorySearch '{"NodeId": "1001", "AvgStarMin": 4.0, "AvgStarMax": 4.9}' --domain 701
  ```
- **返回数据**: data 为 [CategoryListObject](./temu-data-types.md#categorylistobject) 数组。

---

## 二、产品

### 5. 产品详情 (ProductRequest)
- **接口说明**: 查询产品详情
- **消耗请求数**: 1 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | ProductId | String | 是 | 需要查询的产品 Id |
- **使用示例**:
  ```bash
  sorftime api ProductRequest '{"ProductId": "123456789"}' --domain 701
  ```
- **返回数据**: data 为 [ProductSummeryObject](./temu-data-types.md#productsummeryobject)。

> **字段命名提示**（Temu vs Amazon 差异）：
> - Temu 用 `ProductId` 而非 Amazon 的 `asin`
> - 月销量 → `MonthlySaleCount`（Amazon 是 `ListingSalesVolumeOfMonth`）
> - 累计销量 → `CumulativeSaleCount`
> - 价格 → `Price`（Amazon 是 `SalesPrice`）
> - 评论数 → `ReviewCount`（Amazon 是 `RatingsCount`）
> - 托管类型 → `ManagedType`（全托管/半托管，Temu 特有字段）

---

### 6. 按名称搜产品 (ProductSearchFromName)
- **接口说明**: 按名称搜索 Temu 上相关产品，最多返回 200 个产品
- **消耗请求数**: 5 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | Name | String | 是 | 需要搜索的产品名称，支持模糊匹配 |
  | Page | Integer | 否 | 分页，每页最多 100 个产品，默认 1（从 1 开始） |
- **使用示例**:
  ```bash
  sorftime api ProductSearchFromName '{"Name": "bluetooth earphones"}' --domain 701
  ```
- **返回数据**: data 为 [ProductSummeryObject](./temu-data-types.md#productsummeryobject) 数组。

---

### 7. 产品历史趋势 (ProductTrendRequest)
- **接口说明**: 查询产品历史趋势数据（销量、累计销量、销售额、平均价格、评论数、星级）
- **消耗请求数**: 5 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | ProductId | String | 是 | 需要查询的产品 Id |
- **使用示例**:
  ```bash
  sorftime api ProductTrendRequest '{"ProductId": "123456789"}' --domain 701
  ```
- **返回数据**: data 为 [ProductTrendObject](./temu-data-types.md#producttrendobject)。

---

### 8. 产品搜索 (ProductSearch)
- **接口说明**: 多维度筛选产品，支持类目、品牌、卖家、销量、价格等条件
- **消耗请求数**: 5 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | ProductId | String | 否 | 基于 ProductId 查询同类产品 |
  | NodeId | String | 否 | 限定搜索范围为指定类目和其下级类目 |
  | Brand | String | 否 | 查询品牌热销产品 |
  | SellerName | String | 否 | 基于卖家名称查询热销产品 |
  | CumulativeSaleCountMin / Max | Integer | 否 | 累计销量范围 |
  | SaleCountMin / Max | Integer | 否 | 月销量范围 |
  | SaleAmountMin / Max | Number | 否 | 月销额范围 |
  | SaleCountMoMMin / Max | Number | 否 | 月销量环比范围（%） |
  | PriceMin / Max | Number | 否 | 销售价范围 |
  | ManageType | Integer | 否 | 托管类型：0=全部, 1=半托管, 2=全托管 |
  | CommentCountMin / Max | Integer | 否 | 评论数范围 |
  | StarMin / Max | Number | 否 | 星级范围 |
  | SaleTimeMin / Max | String | 否 | 上架时间范围（yyyy-MM-dd） |
- **使用示例**:
  ```bash
  # 搜索全托管、月销量100-50000、星级4.0以上的产品
  sorftime api ProductSearch '{"ManageType": 2, "SaleCountMin": 100, "SaleCountMax": 50000, "StarMin": 4.0}' --domain 701

  # 搜索指定类目的产品
  sorftime api ProductSearch '{"NodeId": "1001", "PriceMin": 5, "PriceMax": 50}' --domain 701
  ```
- **返回数据**: data 为 [ProductSummeryObject](./temu-data-types.md#productsummeryobject) 数组。

---

## 三、卖家

### 9. 店铺查询 (ShopRequest)
- **接口说明**: 查询店铺详情
- **消耗请求数**: 1 次
- **请求参数**:
  | 参数 | 类型 | 必填 | 说明 |
  |------|------|------|------|
  | ShopId | String | 是 | 需要查询的店铺 Id |
- **使用示例**:
  ```bash
  sorftime api ShopRequest '{"ShopId": "SHOP123456"}' --domain 701
  ```
- **返回数据**: data 为 [ShopObject](./temu-data-types.md#shopobject)。
