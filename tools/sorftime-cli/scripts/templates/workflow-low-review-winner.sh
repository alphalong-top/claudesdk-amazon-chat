#!/bin/bash
# workflow-low-review-winner.sh — 低评高销替代机会
# 找月销高但评分差的产品 = 刚需已验证、产品力不足 → 改良后接管市场
# 用法: ./workflow-low-review-winner.sh --keyword "water bottle" --domain 1 [--top 20]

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

KEYWORD=""; DOMAIN=""; TOP=20; OUTDIR="./low-review-$(date +%Y%m%d-%H%M%S)"

[[ "${1:-}" == "--help" || "${1:-}" == "-h" ]] && {
    echo "低评高销替代机会 — 方法论卡片 T2 对应批量执行模板"
    echo "用法: $0 --keyword <keyword> --domain <N> [--top <N>] [--output-dir <dir>]"
    echo ""
    echo "核心逻辑: 替代机会指数 = 月销量 × (5 - 评分) — 全量排序，不用硬阈值"
    echo "对比: SellerSprite 做法是 maxRating≤4.2 AND minUnits≥1000"
    echo "      我们: 评分4.3的产品只是替代指数稍低，仍然可见——可能其他维度极好"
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
echo "[低评高销替代] keyword=$KEYWORD domain=$DOMAIN top=$TOP"
echo "[方法论] 替代机会指数全量排序 — 评分4.3的产品不会消失"

# Step 1: 全量产品拉取
echo "[Step 1/4] 类目全量拉取..."
"$SF_API" CategoryRequest "{\"nodeId\": \"$KEYWORD\"}" --domain "$DOMAIN" > "$OUTDIR/category.json" 2>/dev/null || {
    "$SF_API" ProductQuery "{\"keyword\": \"$KEYWORD\", \"queryType\": \"productSearch\", \"pageSize\": 200}" --domain "$DOMAIN" > "$OUTDIR/search.json" 2>/dev/null
}

# Step 2: 按替代机会指数排序
echo "[Step 2/4] 替代机会指数排序..."
ASINS=$($PYTHON -c "
import json,sys
# Try both file formats
for f in ['$OUTDIR/category.json','$OUTDIR/search.json']:
    try:
        d=json.load(open(f))
        items=d.get('data',{}).get('list',d.get('items',d.get('data',[])))
        if isinstance(items,dict): items=items.get('items',items.get('list',[]))
        if not items: continue
        break
    except: continue

scored=[]
for item in items:
    try:
        sales=float(item.get('ListingSalesVolumeOfMonth',item.get('units',item.get('monthly_units',0))) or 0)
        rating=float(item.get('Ratings',item.get('rating',5)) or 5)
        asin=item.get('Asin',item.get('asin',''))
        title=str(item.get('Title',item.get('title','')))[:40]
        reviews=int(item.get('RatingsCount',item.get('ratings',0)) or 0)
        # 替代机会指数 = 月销量 × (5-评分) × log(评论数+1) 归一化
        import math
        opportunity=sales*max(0,5-rating)*math.log(reviews+2)
        scored.append((opportunity,asin,title,sales,rating,reviews))
    except: pass

scored.sort(key=lambda x:x[0], reverse=True)
valid=[s for s in scored if s[3]>0]

# 展示排名（包括边界产品）
for i,s in enumerate(valid[:$TOP]):
    tag='⭐' if s[4]<=3.8 else ('🟡' if s[4]<=4.2 else '')
    print(f'  #{i+1} {tag} {s[1]}: 替代指数={s[0]:.0f} 月销={s[3]:.0f} 评分={s[4]:.1f} 评论={s[5]}', file=sys.stderr)

# 边界产品（评分>4.2但月销极高的产品——硬阈值系统会全部漏掉）
edge=[s for s in scored if s[3]>0 and s[4]>4.2 and s[3]>5000]
print(f'  边界产品(评分>4.2但月销>5000): {len(edge)}个 — SellerSprite的maxRating≤4.2会全部过滤', file=sys.stderr)
for s in edge[:3]:
    print(f'    {s[1]}: 评分={s[4]:.1f} 月销={s[3]:.0f} — 值得研究改良方向的竞品', file=sys.stderr)

print(','.join([s[1] for s in valid[:$TOP]]))
" 2>/dev/null)
echo "  Top ASINs: $ASINS"

if [ -n "$ASINS" ]; then
    echo "[Step 3/4] 批量查详情..."
    "$SF_BATCH" ProductRequest --input-lines "$ASINS" --param-field asin --domain "$DOMAIN" --output-dir "$OUTDIR/batch" 2>/dev/null

    echo "[Step 4/4] 拉第一个ASIN的评论..."
    FIRST=$(echo "$ASINS" | cut -d',' -f1)
    "$SF_API" ProductReviewsQuery "{\"asin\": \"$FIRST\", \"pageSize\": 50}" --domain "$DOMAIN" > "$OUTDIR/reviews.json" 2>/dev/null
fi

echo "[完成] $OUTDIR/"
