#!/bin/bash
# workflow-fbm-arbitrage.sh — FBM→FBA 转换套利
# 找出FBM发货但销量不错的产品 → 转为FBA抢占Buy Box
# 用法: ./workflow-fbm-arbitrage.sh --keyword "pet supplies" --domain 1 [--top 20]

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

detect_python() {
    if command -v python3 &>/dev/null; then echo "python3"
    elif command -v python &>/dev/null; then echo "python"
    else echo ""; fi
}
PYTHON=$(detect_python)
[ -z "$PYTHON" ] && { echo "Error: Python 3 not found." >&2; exit 1; }

SF_API="$PYTHON ${SCRIPT_DIR}/../sf-api.py"
SF_BATCH="$PYTHON ${SCRIPT_DIR}/../sf-batch.py"

KEYWORD=""; DOMAIN=""; TOP=20; OUTDIR="./fbm-arbitrage-$(date +%Y%m%d-%H%M%S)"

[[ "${1:-}" == "--help" || "${1:-}" == "-h" ]] && {
    echo "FBM→FBA 转换套利 — 方法论卡片 T9 对应批量执行模板"
    echo "用法: $0 --keyword <keyword> --domain <N> [--top <N>] [--output-dir <dir>]"
    echo ""
    echo "核心逻辑: 发现FBM高销量产品 → 评估FBA转换后的Buy Box优势和利润增量"
    echo "  使用FBA转换套利指数全量排序: FBM月销量 × BuyBox溢价率 ÷ FBA预估费用"
    exit 0
}

while [[ $# -gt 0 ]]; do
    case $1 in
        --keyword) KEYWORD="$2"; shift 2 ;;
        --domain) DOMAIN="$2"; shift 2 ;;
        --top) TOP="$2"; shift 2 ;;
        --output-dir) OUTDIR="$2"; shift 2 ;;
        *) echo "用法: $0 --keyword <keyword> --domain <N> [--top <N>]"; exit 1 ;;
    esac
done

[[ -z "$KEYWORD" || -z "$DOMAIN" ]] && { echo "Error: --keyword and --domain required"; exit 1; }

mkdir -p "$OUTDIR"
echo "[FBM套利] keyword=$KEYWORD domain=$DOMAIN top=$TOP"

# Step 1: 全量拉取
echo "[Step 1/4] 全量产品拉取..."
"$SF_API" ProductQuery "{\"keyword\": \"$KEYWORD\", \"queryType\": \"productSearch\", \"pageSize\": 200}" --domain "$DOMAIN" > "$OUTDIR/search.json" 2>/dev/null

# Step 2: 筛选FBM + 套利排序
echo "[Step 2/4] FBM筛选 + 套利指数排序..."
ASINS=$($PYTHON -c "
import json,sys
d=json.load(open('$OUTDIR/search.json'))
items=d.get('data',{}).get('list',d.get('data',{}).get('items',d.get('items',[])))
if isinstance(items,dict): items=items.get('list',items.get('items',[]))

# 找FBM产品
fbm_items=[i for i in items if str(i.get('IsFBA',i.get('isFBA',i.get('Fulfillment','')))).upper() not in ('AMZ','FBA','TRUE','YES','1') or str(i.get('ShipsFrom',i.get('shipsFrom',''))).upper()=='SELLER']

if not fbm_items:
    # 放宽: 用fulfillment字段
    fbm_items=[i for i in items if str(i.get('Fulfillment',i.get('fulfillment',''))).upper() in ('FBM','MFN','MERCHANT','SELLER','NA')]

print(f'FBM产品: {len(fbm_items)}/{len(items)}', file=sys.stderr)

# FBA转换套利指数
scored=[]
for item in fbm_items:
    try:
        asin=item.get('Asin',item.get('asin',''))
        title=str(item.get('Title',item.get('title','')))[:40]
        sales=float(item.get('ListingSalesVolumeOfMonth',item.get('units',item.get('monthly_units',0))) or 0)
        price=float(item.get('SalesPrice',item.get('price',0)) or 0)
        # 预估FBA费用（粗略按重量）
        weight=float(item.get('Weight',item.get('weight',0)) or 0)
        if weight<=0: weight=0.5  # 默认0.5lb
        est_fba=3.0+weight*0.5  # 简化的FBA费估算
        # BuyBox溢价: FBA通常有15-25%的转化优势
        buybox_premium=0.2
        # 套利指数
        score=sales*buybox_premium*price/est_fba if est_fba>0 else 0
        scored.append((score,asin,title,sales,price,weight,est_fba))
    except: pass

scored.sort(key=lambda x:x[0], reverse=True)
for i,s in enumerate(scored[:$TOP]):
    print(f'#{i+1} {s[1]}: 套利指数={s[0]:.0f} 月销={s[3]:.0f} 售价=\${s[4]:.2f} 重量={s[5]:.1f}lb 预估FBA=\${s[6]:.2f}', file=sys.stderr)

print(','.join([s[1] for s in scored[:$TOP]]))
" 2>/dev/null)
echo "  Top FBM ASINs: $ASINS"

if [ -n "$ASINS" ]; then
    echo "[Step 3/4] 批量查详情（含FBA费明细）..."
    "$SF_BATCH" ProductRequest --input-lines "$ASINS" --param-field asin --domain "$DOMAIN" --output-dir "$OUTDIR/batch" 2>/dev/null

    echo "[Step 4/4] 查销量趋势（验证稳定性）..."
    FIRST=$(echo "$ASINS" | cut -d',' -f1)
    "$SF_API" AsinSalesVolume "{\"asin\": \"$FIRST\", \"queryDate\": \"$(date +%Y-%m)-01\"}" --domain "$DOMAIN" > "$OUTDIR/sales.json" 2>/dev/null
fi

echo "[完成] $OUTDIR/"
