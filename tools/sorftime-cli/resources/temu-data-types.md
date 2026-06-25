# Temu 数据类型定义

> 所有 Temu 接口的 `data` 字段类型定义。各接口文档仅说明 `data` 字段的类型，具体字段见本文档。
> 所有接口统一外层返回结构：`RequestLeft`、`RequestConsumed`、`RequestCount`、`Code`、`Message`、`Data`。

---

## CategoryTreeObject

类目树节点。CategoryTree 接口返回此对象的数组。

| 字段 | 类型 | 说明 |
|------|------|------|
| Id | Integer | 类目 Id |
| ParentId | Integer | 父级类目 Id，为 0 表示第一级 |
| NodeId | String | 类目 NodeId |
| Name | String | 类目名称 |
| CNName | String | 类目中文名称 |
| URL | String | 类目 URL 地址（temu.com） |

---

## CategoryObject

类目市场对象。CategoryRequest 接口返回的 `data` 字段。

| 字段 | 类型 | 说明 |
|------|------|------|
| IsSubCategory | Boolean | 是否为细分类目 |
| Products | [ProductSummeryObject](#productsummeryobject) Array | 类目 Best Seller 榜单产品列表 |

---

## CategoryListObject

类目搜索结果对象。CategorySearch 接口返回的 `data` 字段数组元素。

| 字段 | 类型 | 说明 |
|------|------|------|
| Name | String | 类目名称 |
| NodeId | String | 类目 NodeId |
| MonthlySaleCount | Integer | Top100 产品类目月销量 |
| MonthlySaleCountShareRatio | Number | Top100 在 Top600 中的月销量占比（%） |
| MonthlySaleCountMOM | Number | Top100 产品月销量环比（%） |
| MonthlySaleAmount | Number | Top100 产品月销售额 |
| AvgPrice | Number | Top100 产品平均销售价 |
| AvgReviewCount | Integer | Top100 产品平均评论数 |
| AvgStar | Number | Top100 产品平均星级 |
| SellerCount | Integer | Top100 产品卖家数 |
| BrandCount | Integer | Top100 产品品牌数 |
| Top10ProductSaleCountShareRatio | Number | Top10 在 Top100 中的销量占比（%） |
| Top10SellerSaleCountShareRatio | Number | Top10 卖家销量占比（%） |
| SemiManagedShopCount | Integer | 半托管店铺数 |
| SemiManagedShopSaleCount | Integer | 半托管店铺月销量 |
| SemiManagedShopCumulativeSaleCount | Integer | 半托管店铺累计销量 |
| StarSellerCount | Integer | 明星卖家数 |
| StarSellerMonthlySaleCount | Integer | 明星卖家月销量 |
| NewProductCount | Integer | 上线 30 天内新品数量 |
| NewProductSaleCount | Integer | 新品月销量 |
| NewProductSaleCountShareRatio | Number | 新品月销量在 Top600 中的占比（%） |

---

## ProductSummeryObject

产品摘要对象。ProductRequest、ProductSearchFromName、ProductSearch 接口返回的 `data` 字段或数组元素。CategoryRequest 接口返回的 `Products` 数组元素。

| 字段 | 类型 | 说明 |
|------|------|------|
| ProductId | String | 产品 Id |
| ProductName | String | 产品名称 |
| Photo | String | 产品主图 URL |
| StoreName | String | 店铺名称 |
| BrandName | String | 品牌名称 |
| CumulativeSaleCount | Integer | 累计销量 |
| MonthlySaleCount | Integer | 月销量 |
| MonthlySaleAmount | Integer | 月销售额 |
| MonthlySaleCountGrowth | Number | 月销量环比（%） |
| Price | Number | 销售价（当地货币） |
| ManagedType | String | 托管类型：全托管 / 半托管 |
| ReviewCount | Integer | 累计评论数 |
| Star | Number | 评分星级 |
| SaleTime | datetime | 上架时间 |
| Department | Object | 所属大类 `{Name, NodeId}` |
| BsrCategory | Object Array | 所属类目数组 `[{Name, NodeId}, ...]` |

---

## ProductTrendObject

产品历史趋势对象。ProductTrendRequest 接口返回的 `data` 字段。

| 字段 | 类型 | 说明 |
|------|------|------|
| ProductId | String | 产品 ProductId |
| SaleCountTrend | String Array | 按月统计的销量趋势 `["2025-01",null,"2025-02",12000,...]` |
| CumulativeSaleCountTrend | String Array | 按月统计的累计销量趋势 |
| SaleAmountTrend | String Array | 按月统计的销售额趋势（当地货币） |
| AvgPriceTrend | String Array | 按月统计的平均价格趋势 |
| ReviewCountTrend | String Array | 按月统计的评论数量趋势 |
| StarTrend | Number Array | 按月统计的星级趋势（直接返回 Float，如 `4.8`） |

> **趋势数组格式**：偶数下标为月份（如 `"2025-01"`），奇数下标为对应数据值。部分趋势可能为 `null`（产品上新初期无数据）。

---

## ShopObject

店铺对象。ShopRequest 接口返回的 `data` 字段。

| 字段 | 类型 | 说明 |
|------|------|------|
| ShopId | String | 店铺 Id |
| ShopName | String | 店铺名称 |
| ShopPhoto | String | 店铺主图链接 |
| ShopType | String | 店铺类型：普通卖家 / 明星卖家 |
| ShopStar | Integer | 店铺星级 |
| ShopFansCount | Integer | 店铺粉丝数 |
| ProductCount | Integer | 店铺卖进 Top500 产品数 |
| SaleCount | Integer | 店铺卖进 Top500 产品的月销量 |
| SaleAmount | Number | 店铺卖进 Top500 的产品月销额 |
| MaxSaleCategory | Object | 销量最大的细分类目 `{Name, NodeId, SaleCount}` |
| SecondSaleCategory | Object | 销量第二大的细分类目 `{Name, NodeId, SaleCount}` |
| ThirdSaleCategory | Object | 销量第三大的细分类目 `{Name, NodeId, SaleCount}` |
| ManagedType | String | 托管类型：全托管 / 半托管 |
| FansCount | Integer | 店铺粉丝数（与 ShopFansCount 同义） |
| SellerStar | Number | 卖家星级 |
| Top500Products | String Array | 店铺卖进 Top500 产品 Id 清单（直接返回数组，最多 500 个） |
