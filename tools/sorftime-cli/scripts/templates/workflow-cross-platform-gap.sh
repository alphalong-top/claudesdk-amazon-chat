#!/bin/bash
# workflow-cross-platform-gap.sh — 跨平台价差套利 ⭐ Sorftime独家
# Amazon vs Walmart 同品/近似品价格对比，发现跨平台套利机会
# 用法: ./workflow-cross-platform-gap.sh --keyword "yoga mat" --domain 1 [--top 20]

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

KEYWORD=""; DOMAIN=""; TOP=20; OUTDIR="./cross-platform-$(date +%Y%m%d-%H%M%S)"

[[ "${1:-}" == "--help" || "${1:-}" == "-h" ]] && {
    echo "跨平台价差套利 ⭐ — 方法论卡片 T10 对应批量执行模板 (Sorftime独家)"
    echo "用法: $0 --keyword <keyword> --domain <N> [--top <N>] [--output-dir <dir>]"
    echo ""
    echo "独家能力: Amazon + Walmart 双平台数据对比"
    echo "  竞对(SellerSprite)只有Amazon单平台，无法做这个分析"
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
echo "[跨平台价差] keyword=$KEYWORD domain=$DOMAIN top=$TOP"
echo "[独家] Amazon + Walmart 双平台并行采集 — 竞对无此能力"

# Step 1: Amazon 端
echo "[Step 1/3] Amazon 产品拉取..."
"$SF_API" ProductQuery "{\"keyword\": \"$KEYWORD\", \"queryType\": \"productSearch\", \"pageSize\": 200}" --domain "$DOMAIN" > "$OUTDIR/amazon.json" 2>/dev/null

# Step 2: Walmart 端（并行）
echo "[Step 2/3] Walmart 产品拉取..."
"$SF_API" walmart_keyword_search_results "{\"keyword\": \"$KEYWORD\", \"page\": 1}" --domain "$DOMAIN" > "$OUTDIR/walmart.json" 2>/dev/null || \
"$SF_API" WalmartProductQuery "{\"keyword\": \"$KEYWORD\"}" --domain "$DOMAIN" > "$OUTDIR/walmart.json" 2>/dev/null || \
echo "  ⚠️  Walmart 端无数据（可能该类目在Walmart不存在）"

# Step 3: 跨平台价差分析
echo "[Step 3/3] 价差分析..."
$PYTHON -c "
import json,sys

# 加载 Amazon 数据
amz_items=[]
try:
    amz=json.load(open('$OUTDIR/amazon.json'))
    amz_items=amz.get('data',{}).get('list',amz.get('data',{}).get('items',amz.get('items',[])))
    if isinstance(amz_items,dict): amz_items=amz_items.get('list',amz_items.get('items',[]))
except: pass

# 加载 Walmart 数据
wm_items=[]
try:
    wm=json.load(open('$OUTDIR/walmart.json'))
    wm_items=wm.get('data',{}).get('list',wm.get('data',{}).get('items',wm.get('items',[])))
    if isinstance(wm_items,dict): wm_items=wm_items.get('list',wm_items.get('items',[]))
except: pass

print(f'Amazon: {len(amz_items)} 产品')
print(f'Walmart: {len(wm_items)} 产品')

# 跨平台匹配（按品牌名近似匹配）
def get_brand(item):
    return str(item.get('Brand',item.get('brand',''))).lower().strip()

def get_price(item):
    try: return float(item.get('SalesPrice',item.get('price',item.get('Price',0))) or 0)
    except: return 0

amz_by_brand={}
for item in amz_items:
    b=get_brand(item)
    p=get_price(item)
    if b and p>0:
        if b not in amz_by_brand or p<amz_by_brand[b][0]:
            amz_by_brand[b]=(p,item.get('Asin',item.get('asin','')))

wm_by_brand={}
for item in wm_items:
    b=get_brand(item)
    p=get_price(item)
    if b and p>0:
        if b not in wm_by_brand or p<wm_by_brand[b][0]:
            wm_by_brand[b]=(p,item.get('productId',item.get('ProductId','')))

# 找共同品牌
common=set(amz_by_brand.keys()) & set(wm_by_brand.keys())
print(f'共同品牌: {len(common)}')

# 价差排序
gaps=[]
for b in common:
    amz_price,amz_asin=amz_by_brand[b]
    wm_price,wm_pid=wm_by_brand[b]
    gap_pct=(amz_price-wm_price)/wm_price*100 if wm_price>0 else 0
    gaps.append((abs(gap_pct),gap_pct,b,amz_price,wm_price,amz_asin,wm_pid))

gaps.sort(key=lambda x:x[0], reverse=True)

print()
print('=== Top 价差产品 ===')
for i,g in enumerate(gaps[:$TOP]):
    direction='Amazon > Walmart' if g[1]>0 else 'Walmart > Amazon'
    print(f\"#{i+1} {g[2]}: Amazon=\${g[3]:.2f} Walmart=\${g[4]:.2f} 价差={abs(g[1]):.0f}% ({direction})\")

if not gaps:
    print('(未找到共同品牌 — 可能该类目在不同平台品牌生态不同)')

print()
print('=== 方法论对比 ===')
print(f'Sorftime: 跨平台价差指数全量排序 — {len(amz_items)}+{len(wm_items)}个产品双平台对比')
print('SellerSprite: 无此能力 — 仅Amazon单平台')
" 2>/dev/null

echo "[完成] $OUTDIR/"
