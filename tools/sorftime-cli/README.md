# Sorftime CLI 快速参考

> 基于 npm 包 `sorftime-cli`，调用 Sorftime 跨境电商全量 66 个数据接口（Amazon 47 + Shopee 5 + Walmart 14）。

---

## 安装

```bash
npm install -g sorftime-cli

# 配置 profile（token 在 Sorftime 专业版后台获取）
sorftime add myprofile <your-account-sk>
sorftime use myprofile
```

---

## 5 分钟上手

```bash
# 1. 查 类目 Best Seller Top 100
sorftime api CategoryRequest '{"nodeId": "3743561"}' --domain 1

# 2. 查单个产品详情
sorftime api ProductRequest '{"asin": "B0CVM8TXHP"}' --domain 1

# 3. 查关键词 "power bank" 的详情
sorftime api KeywordRequest '{"keyword": "power bank"}' --domain 1

# 4. 多条件组合筛选（关键词：Power Bank + 价格范围：20-50 + 月销量大于500）
sorftime api ProductSearch '{"keyword":"Power Bank","PriceRangeMin":20,"PriceRangeMax":50,"MonthSaleVolumeRangeMin":500}' --domain 1
```

---

## Python 工具速查（可选，提升效率）

| 工具 | 一句话 |
|------|--------|
| `sf-api.py` | 干净 JSON 输出，自动检测错误 |
| `sf-batch.py` | 批量查询 + checkpoint/resume |
| `sf-cache.py` | 大数据（类目树）本地持久化，按需查询 |
| `sf-field-find.py` | 查接口有哪些字段、搜索字段名 |
| `sf-extract.py` | 提取关键字段，标准化输出 |
| `sf-check.py` | 环境预检：profile/domain/endpoint |
| `sf-pick.py` | 选品配方：类目→ASIN→详情→关键词 |
| `sf-monitor.py` | 监控部署：注册+验证 |
| `sf-trend.py` | 趋势追踪：批量拉取+合并 |
| `sf-watch.py` | 异步任务轮询，自动检测完成 |
| `sf-decode.py` | Shopee/Walmart gzip+base64 解码 |

> 所有工具零外部依赖（Python 3 stdlib only）。

---

## 常见字段命名陷阱

API 字段名不规范。查字段前先看这个：

| 你想找的 | 实际字段名 |
|---------|-----------|
| price, 价格 | `SalesPrice` |
| monthly sales, 月销量 | `ListingSalesVolumeOfMonth` |
| reviews, 评论数 | `Ratings` |
| seller, 卖家 | `BuyboxSeller` |
| brand, 品牌 | `Brand` |
| fba | `IsFBA` |

**找不到字段？别判"接口不通"**：
```bash
# 1. 看接口实际返回了哪些字段
python3 scripts/sf-field-find.py ProductRequest --domain 1 --asin B0CVM8TXHP

# 2. 模糊搜索
python3 scripts/sf-field-find.py --search "price"

# 3. 查别名表
cat resources/_field_aliases.md
```

---


## 大数据处理（类目树等）

类目树（CategoryTree）可达 1MB / 250K tokens。**不要让模型全量读**。

```bash
# 首次拉取到本地缓存
python3 scripts/sf-cache.py fetch CategoryTree --domain 1

# 搜索类目节点
python3 scripts/sf-cache.py query CategoryTree "Kitchen"

# 查看节点路径
python3 scripts/sf-cache.py path CategoryTree 3743561

# 查看子节点
python3 scripts/sf-cache.py children CategoryTree 3743561

# 查看缓存状态
python3 scripts/sf-cache.py status
```

---

## 批量操作（带断点续传）

```bash
# 批量查产品
python3 scripts/sf-batch.py ProductRequest --input-list "B0X1,B0X2,B0X3" \
    --param-field asin --domain 1

# 中断后恢复
python3 scripts/sf-batch.py ProductRequest --input-file asins.txt \
    --param-field asin --domain 1 \
    --resume ./sf-batch-output/session_xxx/checkpoint.json

# 自动找最新未完成会话
python3 scripts/sf-batch.py ... --resume-latest ./sf-batch-output/
```

---
## Domain 速查

| 平台 | domain | 说明 |
|------|--------|------|
| Amazon US | 1 | 美国站 |
| Amazon UK | 2 | 英国站 |
| Amazon DE | 3 | 德国站 |
| Amazon JP | 7 | 日本站 |
| Shopee VN | 201 | 越南站 |
| Shopee TH | 204 | 泰国站 |
| Walmart US | 21 | 美国站 |

完整 Domain 表见 `resources/_common.md`。


---

## 文件索引

```
sorftime-cli/
├── SKILL.md                              # 主索引 + 触发器
├── README.md                             # 快速参考指南
└── resources/
|   ├── _common.md                        # 公共：Domain 表 / 错误码 / 返回结构 / CLI 模板
|   ├── account.md                        # 跨平台通用账户管理（3 接口）
|   ├── amazon-category.md                # Amazon 类目 5 接口
|   ├── amazon-product.md                 # Amazon 产品核心 11 接口
|   ├── amazon-product-realtime.md        # Amazon 产品实时采集 5 接口
|   ├── amazon-keyword.md                 # Amazon 关键词 12 接口
|   ├── amazon-monitoring.md              # Amazon 监控通用规则（索引）
|   ├── amazon-monitoring-keyword.md      # Amazon 关键词监控 5 接口
|   ├── amazon-monitoring-bestseller.md   # Amazon Best Seller 监控 4 接口
|   ├── amazon-monitoring-seller.md       # Amazon 跟卖监控 5 接口
|   ├── amazon-recipes.md                 # 多接口编排配方（CLI 差异化场景）
|   ├── shopee-api.md                     # Shopee 5 接口
|   ├── shopee-data-types.md              # Shopee 数据类型定义
|   ├── walmart-api.md                    # Walmart 类目+产品 5 接口
|   ├── walmart-keyword.md                # Walmart 关键词+词库 9 接口
|   └── walmart-data-types.md             # Walmart 数据类型定义
└── scripts/
    ├── _sf_lib.py               # 共享库
    ├── _sf_session.py           # 会话/checkpoint 系统
    ├── sf-*.py                  # 功能工具
    └── templates/               # Shell 工作流模板
```

---

## 常见问题

- **返回 Code=11 "暂无数据"**：该 ASIN/类目在 Sorftime 库中无数据，换一个有数据的 ASIN
- **返回 401 "接口未开放"**：`ProductTrend` 等接口当前未对用户开放
- **返回 Code=10 "参数错误"**：检查 JSON 参数格式（单引号包裹、PascalCase endpoint）
- **请求频率**：最高 10 次/秒，批量查询时加 `sleep 0.2`
- **字段找不到**：先查 `resources/_field_aliases.md` 或用 `sf-field-find.py`，别判"接口不通"
- **批量中断**：用 `sf-batch.py --resume` 恢复，不浪费已消耗配额
- **大数据集**：用 `sf-cache.py` 本地持久化后按需查询，不让模型全量加载

详细故障排查见 `resources/_common.md` §12。
