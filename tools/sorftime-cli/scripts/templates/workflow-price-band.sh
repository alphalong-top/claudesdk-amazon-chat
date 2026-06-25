#!/bin/bash
# workflow-price-band.sh — 价格带甜蜜点
# 在类目中找出需求高但竞争密度低的价格区间
# 用法: ./workflow-price-band.sh --node-id 3743561 --domain 1 [--output-dir ./priceband]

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

NODE_ID=""; DOMAIN=""; OUTDIR="./priceband-$(date +%Y%m%d-%H%M%S)"

[[ "${1:-}" == "--help" || "${1:-}" == "-h" ]] && {
    echo "价格带甜蜜点 — 方法论卡片 T12 对应批量执行模板"
    echo "用法: $0 --node-id <nodeId> --domain <N> [--output-dir <dir>]"
    echo ""
    echo "核心逻辑: 价格带机会指数 = 需求密度 ÷ 竞争密度"
    echo "不是筛掉某些价格带——而是把每个价格带的机会值算出来排序"
    exit 0
}

while [[ $# -gt 0 ]]; do
    case $1 in
        --node-id) NODE_ID="$2"; shift 2 ;;
        --domain) DOMAIN="$2"; shift 2 ;;
        --output-dir) OUTDIR="$2"; shift 2 ;;
        *) echo "用法: $0 --node-id <nodeId> --domain <N> [--output-dir <dir>]"; exit 1 ;;
    esac
done

[[ -z "$NODE_ID" || -z "$DOMAIN" ]] && { echo "Error: --node-id and --domain required"; exit 1; }

mkdir -p "$OUTDIR"
echo "[价格带甜蜜点] nodeId=$NODE_ID domain=$DOMAIN"

# Step 1: 类目报告
echo "[Step 1/3] 类目报告拉取..."
"$SF_API" CategoryReport "{\"nodeId\": \"$NODE_ID\"}" --domain "$DOMAIN" > "$OUTDIR/category.json" 2>/dev/null

# Step 2: 全量产品 + 价格分布
echo "[Step 2/3] 全量产品拉取..."
"$SF_API" CategoryRequest "{\"nodeId\": \"$NODE_ID\"}" --domain "$DOMAIN" > "$OUTDIR/products.json" 2>/dev/null

# Step 3: 价格带分析
echo "[Step 3/3] 价格带机会分析..."
$PYTHON -c "
import json,sys

items=[]
for f in ['$OUTDIR/products.json','$OUTDIR/category.json']:
    try:
        d=json.load(open(f))
        items=d.get('data',{}).get('list',d.get('items',d.get('data',[])))
        if isinstance(items,dict): items=items.get('list',items.get('items',[]))
        if items: break
    except: pass

if not items:
    print('No product data found')
    sys.exit(0)

# 定义价格带
bands=[(0,10),(10,20),(20,30),(30,50),(50,80),(80,120),(120,200),(200,500)]
results=[]

for lo,hi in bands:
    in_band=[i for i in items if True]
    in_band=[]
    for item in items:
        try:
            price=float(item.get('SalesPrice',item.get('price',item.get('Price',0))) or 0)
            if lo<=price<hi:
                sales=float(item.get('ListingSalesVolumeOfMonth',item.get('units',item.get('monthly_units',0))) or 0)
                rating=float(item.get('Ratings',item.get('rating',5)) or 5)
                reviews=int(item.get('RatingsCount',item.get('ratings',0)) or 0)
                in_band.append((price,sales,rating,reviews))
        except: pass

    if in_band:
        total_sales=sum(s for _,s,_,_ in in_band)
        avg_rating=sum(r for _,_,r,_ in in_band)/len(in_band)
        count=len(in_band)
        # 机会指数 = 总销量 / 产品数量（需求密度）- 竞争越少越好
        density=total_sales/count if count>0 else 0
        # 额外: 高评分意味着产品成熟度高，新进入者可能有机会
        opportunity=density*(1-avg_rating/5.5)  # 评分越高越难进入

        band_label=f'\${lo}-\${hi-1}'
        results.append((opportunity,band_label,count,total_sales,avg_rating,density))
        print(f'  {band_label}: {count}个产品 总月销={total_sales:.0f} 均价评={avg_rating:.1f} 密度={density:.0f} 机会指数={opportunity:.0f}')
    else:
        band_label=f'\${lo}-\${hi-1}'
        results.append((0,band_label,0,0,0,0))
        print(f'  {band_label}: 0个产品 — 可能是定价真空带!')

results.sort(key=lambda x:x[0], reverse=True)
print()
print('=== 价格带机会排名 ===')
for i,r in enumerate(results):
    tag='⭐' if r[2]>0 and r[4]<4.3 else ''
    print(f'#{i+1} {tag} {r[1]}: 机会指数={r[0]:.0f} ({r[2]}个产品, 均评={r[4]:.1f})')

# 找定价真空带
vacuum=[r for r in results if r[2]==0]
if vacuum:
    print(f'  定价真空带: {len(vacuum)}个 — 完全无竞争!')
print()
print('[方法论] 所有价格带都在排名中——没有硬阈值过滤,无悬崖效应')
" 2>/dev/null

echo "[完成] $OUTDIR/"
