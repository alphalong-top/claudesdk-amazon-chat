# TikTok 数据类型定义

> 所有 TikTok 接口的 `data` 字段类型定义。各接口文档仅说明 `data` 字段的类型，具体字段见本文档。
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
| URL | String | 类目 URL 地址（seller.tiktok.com） |

---

## CategoryObject

类目市场对象。CategoryRequest 接口返回的 `data` 字段。

| 字段 | 类型 | 说明 |
|------|------|------|
| IsSubCategory | Boolean | 是否为细分类目 |
| Products | [ProductSummeryObject](#productsummeryobject) Array | 类目 Best Seller 榜单产品列表 |

---

## CategoryListObject

类目搜索结果对象。CategorySearch 接口返回的 `data` 字段。

| 字段 | 类型 | 说明 |
|------|------|------|
| Name | String | 类目名称 |
| NodeId | String | 类目 NodeId |
| Photo | String Array | 类目下产品图片 URL 数组 |
| MonthlySaleCount | Integer | 月销量 |
| MonthlySaleCountMoM | Number | 月销量环比（%，负值表示下降） |
| MonthlySaleAmount | Number | 月销额 |
| MonthlySaleAmountMOM | Number | 月销额环比（%，负值表示下降） |
| CumulativeSaleCount | Integer | 累计销量 |
| WeeklySaleCount | Integer | 周销量 |
| WeeklySaleCountMoM | Number | 周销量环比（%，负值表示下降） |
| WeeklySaleAmount | Number | 周销额 |
| WeeklySaleAmountMoM | Number | 周销额环比（%，负值表示下降） |
| AvgPrice | Number | 平均销售价 |
| AvgPriceMoM | Number | 平均销售价环比（%，负值表示下降） |
| AvgReviewCount | Integer | 平均评论数 |
| AvgStar | Number | 平均星级 |
| ShopCount | Integer | 产品来源店铺数 |
| Top10ProductMonthlySaleCountShare | Number | Top10 产品月销量占比（%） |
| Top10SellerMonthlySaleCountShare | Number | Top10 卖家月销量占比（%） |
| Top10ProductWeeklySaleCountShare | Number | Top10 产品周销量占比（%） |
| Top10SellerWeeklySaleCountShare | Number | Top10 卖家周销量占比（%） |
| NewProductCount | Integer | 上架 3 个月内新产品数量 |
| NewProductMonthlySaleCount | Integer | 上架 3 个月内新产品月销量 |
| NewProductMonthlySaleAmount | Number | 上架 3 个月内新产品月销额 |
| NewProductMonthlySaleCountShare | Number | 上架 3 个月内新产品月销量占比（%） |
| NewProducAvgStar | Number | 上架 3 个月内新产品平均星级 |
| NewProductAvgReviewCount | Integer | 上架 3 个月内新产品平均评价数 |
| NewProductWeeklySaleCount | Integer | 上架 3 个月内新产品周销量 |
| NewProductWeeklySaleAmount | Number | 上架 3 个月内新产品周销额 |
| AvgVariationCount | Integer | 平均子体数 |

---

## ProductSummeryObject

产品摘要对象。ProductRequest、ProductSearchFromName、ProductSearch 接口返回的 `data` 字段或数组元素。CategoryRequest 接口返回的 `Products` 数组元素。

| 字段 | 类型 | 说明 |
|------|------|------|
| ProductId | String | 产品 Id |
| ProductName | String | 产品名称 |
| Photo | String | 产品主图 URL |
| StoreName | String | 店铺名称 |
| ShopType | String | 店铺类型：官方店铺/金星卖家/银星卖家/普通卖家 |
| BrandName | String | 品牌名称 |
| MonthlySaleCount | Integer | 月销量 |
| MonthlySaleAmount | Number | 月销额 |
| WeeklySaleCount | Integer | 周销量 |
| WeeklySaleAmount | Number | 周销额 |
| CumulativeSaleCount | Integer | 累计销量 |
| Price | Number | 销售价（当地货币） |
| AuthorCount | Integer | 带货达人数（仅 US 站有数据） |
| VideoCount | Integer | 带货视频数（仅 US 站有数据） |
| SubCategory | String | 产品所属细分类目（JSON 格式 `{"Name":"...", "NodeId":"..."}`） |
| Star | Number | 评分星级 |
| ReviewCount | Integer | 评论数量 |
| IsFreeShipping | Boolean | 是否包邮 |
| ShippingFee | Number | 邮费（当地货币） |
| Location | String | 发货地 |
| ExposureTime | String | 产品曝光时间（yyyy-MM-dd） |

---

## ProductTrendObject

产品历史趋势对象。ProductTrendRequest 接口返回的 `data` 字段。

| 字段 | 类型 | 说明 |
|------|------|------|
| ProductId | String | 产品 ProductId |
| SaleCountTrend | String Array | 销量趋势（偶数下标为周期标识，奇数下标为销量） |
| CumulativeSaleCountTrend | String Array | 累计销量趋势 |
| SaleAmountTrend | String Array | 销售额趋势（当地货币） |
| AvgPriceTrend | String Array | 平均价格趋势（仅价格变化时记录） |
| ReviewCountTrend | String Array | 评论数量趋势 |
| StarTrend | String Array | 星级趋势（470 表示 4.7 星） |
| VideoCountTrend | String Array | 新增带货视频数趋势 |
| InfluencerCountTrend | String Array | 新增带货达人数趋势 |

> **趋势数组格式**：
> - Type=1（按周）：标识格式为 `"YYYY-MM 第WW周"`（如 `"2026-04 第01周"`）
> - Type=2（按月）：标识格式为 `"YYYY-MM"`（如 `"2026-04"`）
> - 数组结构：`["周期标识1", 值1, "周期标识2", 值2, ...]`
> - AvgPriceTrend 仅在价格变化时记录数据点，最后一个数据为截止记录点

---

## ShopObject

店铺对象。ShopRequest、ShopSearch 接口返回的 `data` 字段或数组元素。

| 字段 | 类型 | 说明 |
|------|------|------|
| SellerId | String | 卖家 Id |
| StoreName | String | 店铺名称 |
| Photo | String | 店铺主图 URL |
| ShopType | String | 店铺类型：官方店铺/普通商家/金星商家/银星商家 |
| FansCount | Integer | 粉丝数 |
| SellerProductCount | Integer | 卖家产品数 |
| SellerCumulativeSaleCount | Integer | 卖家累计销量 |
| SellerReviewCount | Integer | 卖家评论数 |
| SellerStar | Number | 卖家评分 |
| ProductCount | Integer | 卖家卖入细分类目 Top300 的产品数 |
| NewProductCount | Integer | 卖家卖入细分类目 Top300 的新品数 |
| MonthlySaleCount | Integer | 卖家卖入细分类目 Top300 产品的月销量 |
| MonthlySaleAmount | Number | 卖家卖入细分类目 Top300 产品的月销额 |
| WeeklySaleCount | Integer | 卖家卖入细分类目 Top300 产品的周销量 |
| WeeklySaleAmount | Integer | 卖家卖入细分类目 Top300 产品的周销额 |
| MaxCategory | String | 最大经营类目（JSON 格式 `{"Name":"...", "NodeId":"..."}`） |
| SecondCategory | String | 第二经营类目（JSON 格式） |
| ThirdCategory | String | 第三经营类目（JSON 格式） |

---

## AuthorObject（仅 US 站）

达人对象。AuthorRequest 接口返回的 `data` 字段。

| 字段 | 类型 | 说明 |
|------|------|------|
| AuthorId | String | 达人 Id |
| AuthorName | String | 达人名称 |
| AuthorCategory | String | 达人类别 |
| Avatar | String | 达人头像 URL |
| FansCount | Integer | 粉丝数 |
| Recent30DayFansGrowth | Integer | 近 30 日涨粉数 |
| LikeCount | Integer | 获赞数 |
| Recent30DayLikeCount | Integer | 近 30 日获赞数 |
| VideoCount | Integer | 发布视频数 |
| PromoVideoCount | Integer | 带货视频数 |
| Recent30DayVideoCount | Integer | 近 30 日发布视频数 |
| PromoProductCount | Integer | 带货商品数 |
| Recent30DayNewPromoCount | Integer | 近 30 日新增带货数 |
| MaxCategory | String | 最大带货类目（JSON 格式） |
| SecondCategory | String | 第 2 带货类目（JSON 格式） |
| ThirdCategory | String | 第 3 带货类目（JSON 格式） |
| Recent15VideoAvgViews | Number | 最近 15 个视频平均播放量 |
| Recent15VideoAvgLikes | Number | 平均获赞数 |
| Recent15LikeInteractionRate | Number | 点赞互动率（百分比） |
| Recent15AvgReviewCount | Number | 平均评论数 |
| Recent15ReviewInteractionRate | Number | 评论互动率（百分比） |
| IsBlueVerified | Boolean | 蓝 V 认证 |
| IsMCN | Boolean | 机构账号 |
| IsRelationShop | Boolean | 是否有关联店铺 |

---

## VideoObject（仅 US 站）

视频对象。VideoRequest 接口返回的 `data` 字段。

| 字段 | 类型 | 说明 |
|------|------|------|
| VideoId | String | 视频 Id |
| VideoTitle | String | 视频标题 |
| Thumbnail | String | 视频封面 URL |
| PublishTime | datetime | 视频发布时间 |
| Tags | String Array | 视频标签列表 |
| AuthorId | String | 达人 Id |
| AuthorName | String | 达人名称 |
| AuthorAvatar | String | 达人头像 URL |
| AuthorCategory | String | 达人类别 |
| AuthorFansCount | Integer | 达人粉丝数 |
| AuthorRecent30DayFansGrowth | Integer | 达人近 30 日涨粉数 |
| AuthorLikeCount | Integer | 达人获赞数 |
| AuthorRecent30DayLikeCount | Integer | 达人近 30 日获赞数 |
| AuthorVideoCount | Integer | 达人发布视频数 |
| AuthorRecent30DayVideoCount | Integer | 达人近 30 日发布视频数 |
| Views | Integer | 播放量 |
| Likes | Integer | 点赞数 |
| LikeInteractionRate | Number | 点赞互动率（百分比） |
| ReviewCount | Integer | 评论数 |
| ReviewInteractionRate | Number | 评论互动率（百分比） |
| Shares | Integer | 分享数 |
| EstimatedPromoSales | Integer | 带货商品预估销量 |
| EstimatedPromoSalesAmount | Integer | 带货商品预估销售额 |
| ProductId | String | 带货商品 Id |

---

## TagObject（仅 US 站）

视频标签对象。VideoTagSearch 接口返回的 `data` 字段数组元素。

| 字段 | 类型 | 说明 |
|------|------|------|
| TagName | String | 标签名称 |
| RelatedVideoCount | Integer | 相关带货视频数 |
| MonthlyViews | Integer | 带货视频月播放量 |
| MonthlyLikes | Integer | 带货视频月获赞数 |
| IsNewTag | Boolean | 是否新标签 |
| RelatedProductCount | Integer | 相关带货产品数 |
| MaxCategory | String | 最大带货类目（JSON 格式） |
| SecondCategory | String | 第 2 带货类目（JSON 格式） |
| ThirdCategory | String | 第 3 带货类目（JSON 格式） |
