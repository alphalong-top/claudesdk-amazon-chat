# Shopee 数据类型定义

> 所有 Shopee 接口的 `data` 字段类型定义。各接口文档仅说明 `data` 字段的类型，具体字段见本文档。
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
| URL | String | 类目 URL 地址（shopee.xxx） |

---

## CategoryObject

类目市场对象。CategoryRequest 接口返回的 `data` 字段。

| 字段 | 类型 | 说明 |
|------|------|------|
| SubCategory | Boolean | 是否为细分类目 |
| Products | [ProductSummeryObject](#productsummeryobject) Array | 类目下产品列表 |

---

## ProductSummeryObject

产品摘要对象。ProductRequest 接口返回的 `data` 字段。CategoryRequest 接口返回的 `Products` 数组元素。ProductSearchFromName 接口返回的数组元素。

| 字段 | 类型 | 说明 |
|------|------|------|
| Title | String | 产品名称 |
| Photo | String Array | 产品主图 URL 数组 |
| ProductId | String | 产品 Id |
| UpdateTime | String | 数据更新时间 |
| SalesCount | Integer | 近 30 日销量 |
| SalesAmount | Number | 近 30 日销售额 |
| SalesCalcTime | String | 计算产品销量的时间 |
| SaleIsCorrection | Boolean | 是否做了销量校准（true 表示已校准，此时建议调用 ProductTrend 重新拉取） |
| HisSalesCount | Integer | 累计销量 |
| ShopId | String | 卖家店铺 Id |
| ShopName | String | 卖家店铺名称 |
| ShopLocation | String | 店铺来源城市 |
| ShopLocType | String | 店铺为本土店或跨境店 |
| ShopType | String | 店铺类型：普通店、优选店、旗舰店 |
| Price | Number | 产品销售价 |
| ListPrice | Number | 划线价 |
| Discount | Number | 折扣率（如 46.00 表示降价 46%） |
| Brand | String | 产品品牌 |
| BrandId | String | 品牌 Id |
| Ratings | Number | 评分星级（如 4.8） |
| RatingCount | Integer | 评论数量 |
| SaleTime | String | 产品上线时间 |
| RatingDetail | String | 星级组成 JSON 数组：[1 星数量,2 星数量,3 星数量,4 星数量,5 星数量] |
| BSRCategory | String | 所属细分类目 JSON 数组：[["类目名称","NodeId","排名"],...] |

---

## ProductItemObject

产品列表项对象。ProductSearch 接口返回的 `Products` 数组元素。

| 字段 | 类型 | 说明 |
|------|------|------|
| Title | String | 产品名称 |
| Photo | String Array | 产品主图 URL 数组 |
| ProductId | String | 产品 Id |
| SalesCountOf7D | Integer | 近 7 日销量 |
| SalesCount | Integer | 月销量（近 30 日销量） |
| MonthlySalesGrowth | Number | 月销环比（%，正值上升，负值下降） |
| SalesAmount | Number | 月销额（近 30 日销售额），当地货币 |
| HisSalesCount | Integer | 累计销量 |
| Price | Number | 销售价 |
| ShopType | String | 店铺类型：普通店铺、优选店铺、旗舰店铺 |
| ShopLocType | String | 卖家来源：本土店、跨境店 |
| SalesTime | String | 上架时间（yyyy-MM-dd） |
| RatingCount | Integer | 评论数量 |
| LikeCount | Integer | 点赞数 |
| GoodRate | Number | 好评率（%） |
| BadRate | Number | 差评率（%） |
| Category | String | 所属大类 |
| SubCategory | Array | 所属细分类目数组 |
| Ratings | Number | 星级 |
| VariationCount | Integer | 子体数量 |

---

## ProductRelatedObject

关键词关联产品对象。KeywordRelationResults 接口返回的数组元素。

| 字段 | 类型 | 说明 |
|------|------|------|
| Title | String | 产品名称 |
| Photo | String Array | 产品主图 URL 数组 |
| ProductId | String | 产品 Id |
| SalesCount | Integer | 月销量（近 30 日销量） |
| HisSalesCount | Integer | 累计销量 |
| SalesAmount | Number | 月销额（近 30 日销售额），当地货币 |
| SalesTime | String | 上架时间（yyyy-MM-dd） |
| RatingCount | Integer | 评价数量 |
| Ratings | Number | 评分星级 |
| LikeCount | Integer | 点赞数 |
| ShopName | String | 店铺名称 |
| Price | Number | 销售价格 |
| VariationCount | Integer | 变体数量 |
| Saleshare | Number | 月度流量图中该产品的销量占比（%） |
| Category | String | 所在类别（所属大类） |
| HasMainVideo | Boolean | 是否有主图视频 |
| IsOfficialStore | Boolean | 是否官方旗舰店 |

---

## ProductArrayObject

产品列表容器。ProductSearch 接口返回的 `data` 字段。

| 字段 | 类型 | 说明 |
|------|------|------|
| Page | Integer | 当前页码 |
| PageCount | Integer | 共有多少页 |
| Products | [ProductItemObject](#productitemobject) Array | 产品列表 |

---

## ProductTrendObject

产品历史趋势对象。ProductTrend 接口返回的 `data` 字段。

| 字段 | 类型 | 说明 |
|------|------|------|
| ProductId | String | 产品 Id |
| SaleCountTrend | String | 按日统计的近 30 日销量趋势数组：`["20231001","775","20231002","765",...]` |
| SaleTotalCountTrend | String | 累计销量趋势数组：`["20231001","100","20231002","200",...]` |
| PriceTrend | String | 价格趋势数组（仅在价格变化时记录）：`["20241001","19.99","20241102","18.99",...]` |
| ReviewCountTrend | String | 按月统计评论数量趋势数组：`["202310","1251","202311","1252",...]` |
| StarTrend | String | 按月统计星级趋势数组（450 表示 4.5 星）：`["202310","450","202311","450",...]` |

**趋势数据格式说明**：

- 数组格式：偶数下标为日期/月份，奇数下标为对应数据值
- 价格趋势：仅在价格变化时记录，最后一个数据为截止日期
  - 例如：`["20241001","19.99","20241102","18.99","20250402","18.99"]`
- 星级趋势：450 表示 4.5 星

---

## KeywordQueryPatternObject

关键词查询模式。KeywordQuery 接口的 `Pattern` 参数。

| 字段 | 类型 | 说明 |
|------|------|------|
| Keyword | String | 查询的关键词 |
| RankCondition | String Array | 月搜索排名筛选条件，长度为 2 的数组：[最小值, 最大值]。如 `[1,5000]` 筛选排名 1-5000；`[0,10000]` 筛选小于 10000；`[10000]` 筛选大于 10000 |
| SearchVolumeCondition | String Array | 近 30 日搜索量筛选条件，长度为 2 的数组：[最小值, 最大值] |

---

## KeywordSummeryObject

关键词摘要对象。KeywordQuery、KeywordSearch 接口返回的数组元素。

| 字段 | 类型 | 说明 |
|------|------|------|
| Keyword | String | 关键词 |
| KeywordCNName | String | 关键词中文名称 |
| Images | String Array | 某次搜索结果前 10 个产品图片（用于快速识别关键词） |
| Rank | Integer | 月搜索排名 |
| SearchVolume | Integer | 近 30 天搜索量 |
| ProductCount | Integer | 竞品数量 |
| SearchVolumeTrend | String Array | 关键词搜索量趋势：`[202201,1000,202202,1010,...]`（偶数下标为月份，奇数下标为预计月搜索量） |
| SearchRankTrend | String | 关键词搜索排名趋势：`[202201,10,202202,15,...]`（偶数下标为月份，奇数下标为搜索排名） |
| CPC | Integer | CPC 精准竞价，单位为当地货币最小单位 |
| Season | String | 旺季标识 |

---

## ShopObject

店铺对象。ShopRequest 接口返回的 `data` 字段。

| 字段 | 类型 | 说明 |
|------|------|------|
| ShopId | String | 店铺 Id |
| ShopName | String | 店铺名称 |
| ShopLocation | String | 店铺来源地 |
| ShopImage | String | 店铺主图链接 |
| ShopType | String | 店铺类型：普通店、优选店、旗舰店 |
| ShopLocType | String | 店铺为本土店或跨境店 |
| SaleDate | String | 开店日期（例：2020-09-20） |
| ShopStar | Integer | 店铺星级（例：4.50 表示 4.5 星） |
| ShopRating | Integer Array | 店铺评论数 JSON 数组：[好评价数, 中性评价数, 差评价数] |
| Top500ProductCount | Integer | 店铺卖进 Top500 的产品数 |
| Top500SalesCount | Integer | 店铺卖进 Top500 产品月销量 |
| Top500SalesAmount | Number | 店铺卖进 Top500 产品月销额 |
| Top500Products | String | 店铺卖进 Top500 产品 Id 清单 JSON 数组（最多 500 个） |
