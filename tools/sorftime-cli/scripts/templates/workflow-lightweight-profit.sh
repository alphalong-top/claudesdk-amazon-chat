#!/bin/bash
# workflow-lightweight-profit.sh — 轻小件利润优化
# 从目标关键词出发，全量排序（非硬阈值过滤），找出利润效率最高的轻小件
# 用法: ./workflow-lightweight-profit.sh --keyword "kitchen storage" --domain 1 [--top 20] [--output-dir ./lightweight]

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

detect_python() {
    if command -v python3 &>/dev/null; then
        echo "python3"
    elif command -v python &>/dev/null; then
        echo "python"
    else
        echo ""
    fi
}
PYTHON=$(detect_python)
if [ -z "$PYTHON" ]; then
    echo "Error: Python 3 not found. Install Python 3 or use the pure CLI path." >&2
    exit 1
fi

SF_API="$PYTHON ${SCRIPT_DIR}/../sf-api.py"
SF_BATCH="$PYTHON ${SCRIPT_DIR}/../sf-batch.py"
SF_EXTRACT="$PYTHON ${SCRIPT_DIR}/../sf-extract.py"

KEYWORD=""
DOMAIN=""
TOP=20
OUTDIR="./lightweight-$(date +%Y%m%d-%H%M%S)"

usage() {
    echo "轻小件利润优化 — 方法论卡片 T5 对应批量执行模板"
    echo "用法: $0 --keyword <keyword> --domain <N> [--top <N>] [--output-dir <dir>]"
    echo ""
    echo "核心逻辑: 用利润效率指数(利润率×销量÷FBA费)全量排序，不做硬阈值过滤"
    echo "对比: SellerSprite 做法是 minPrice≥\$20 AND maxFba≤\$4.0 AND minProfit≥0.5"
    echo "      我们不做任何硬阈值——全量排名，\$19.99的产品只是排名靠后，不会消失"
    exit 1
}

[[ "${1:-}" == "--help" || "${1:-}" == "-h" ]] && usage

while [[ $# -gt 0 ]]; do
    case $1 in
        --keyword) KEYWORD="$2"; shift 2 ;;
        --domain) DOMAIN="$2"; shift 2 ;;
        --top) TOP="$2"; shift 2 ;;
        --output-dir) OUTDIR="$2"; shift 2 ;;
        *) usage ;;
    esac
done

[[ -z "$KEYWORD" || -z "$DOMAIN" ]] && usage

mkdir -p "$OUTDIR"
echo "[轻小件利润优化] keyword=$KEYWORD domain=$DOMAIN top=$TOP outdir=$OUTDIR"
echo "[方法论] 使用利润效率指数全量排序（无硬阈值过滤）"

call_api() {
    local outfile="$1"; shift
    if "$SF_API" "$@" > "$outfile" 2>/tmp/sf_lw_err.$$; then
        return 0
    else
        echo "  ⚠️  步骤跳过: $(head -1 /tmp/sf_lw_err.$$ 2>/dev/null)" >&2
        return 1
    fi
}

# Step 1: 全量拉取 — 不做 minPrice/maxFba/minProfit 硬阈值
echo "[Step 1/4] 关键词全量产品拉取（无阈值过滤）..."
if call_api "$OUTDIR/search.json" ProductQuery "{\"keyword\": \"$KEYWORD\", \"queryType\": \"productSearch\", \"pageSize\": 200}" --domain "$DOMAIN"; then
    PRODUCT_COUNT=$($PYTHON -c "
import json,sys
d=json.load(open('$OUTDIR/search.json'))
items=d.get('data',{}).get('list',d.get('data',{}).get('items',d.get('items',[])))
print(len(items) if isinstance(items,list) else 0)
" 2>/dev/null || echo "0")
    echo "  全量产品数: $PRODUCT_COUNT"

    # Step 2: 提取 Top N ASIN 按利润效率排序
    echo "[Step 2/4] 按利润效率指数排序提取 Top $TOP..."
    ASINS=$($PYTHON -c "
import json,sys,math
d=json.load(open('$OUTDIR/search.json'))
items=d.get('data',{}).get('list',d.get('data',{}).get('items',d.get('items',[])))
if not items:
    items=d.get('items',[])

# 利润效率指数 = 利润率% × 月销量 / FBA费
# 缺失字段不设默认值，标记为unknown排在后面
scored=[]
for item in items:
    try:
        price=float(item.get('SalesPrice',item.get('price',0)) or 0)
        profit_rate=float(item.get('Profit',item.get('profit',0)) or 0)
        fba=float(item.get('FbaFee',item.get('fba',item.get('maxFba',1))) or 1)
        units=float(item.get('ListingSalesVolumeOfMonth',item.get('units',item.get('monthly_units',0))) or 0)
        asin=item.get('Asin',item.get('asin',''))
        if price>0 and fba>0:
            score=profit_rate*units/fba
        else:
            score=-1
        scored.append((score,asin,price,profit_rate,fba,units))
    except:
        pass

scored.sort(key=lambda x:x[0], reverse=True)
valid=[s for s in scored if s[0]>=0]
print(f'  有效评分产品: {len(valid)}/{len(scored)}', file=sys.stderr)
for i,s in enumerate(valid[:$TOP]):
    print(f'  #{i+1} {s[1]}: 指数={s[0]:.0f} 价格=\${s[2]:.2f} 利润率={s[3]*100:.0f}% FBA=\${s[4]:.2f} 月销={s[5]:.0f}', file=sys.stderr)
print(','.join([s[1] for s in valid[:$TOP]]))
" 2>/dev/null)
    echo "  Top ASINs: $ASINS"

    if [ -n "$ASINS" ]; then
        # Step 3: 批量查产品详情
        echo "[Step 3/4] 批量查产品详情..."
        "$SF_BATCH" ProductRequest --input-lines "$ASINS" --param-field asin --domain "$DOMAIN" --output-dir "$OUTDIR/batch" 2>/dev/null || \
        call_api "$OUTDIR/products.json" ProductRequest "{\"asin\": \"$ASINS\"}" --domain "$DOMAIN"

        # Step 4: 反查关键词（只看第一个）
        FIRST_ASIN=$(echo "$ASINS" | cut -d',' -f1)
        echo "[Step 4/4] 反查 $FIRST_ASIN 流量词..."
        call_api "$OUTDIR/keywords.json" ASINRequestKeywordv2 "{\"asin\": \"$FIRST_ASIN\", \"pageSize\": 50}" --domain "$DOMAIN"

        echo ""
        echo "=== 灰色地带提示 ==="
        $PYTHON -c "
import json,sys
d=json.load(open('$OUTDIR/search.json'))
items=d.get('data',{}).get('list',d.get('data',{}).get('items',d.get('items',[])))
if not items: items=d.get('items',[])
scored=[]
for item in items:
    try:
        price=float(item.get('SalesPrice',item.get('price',0)) or 0)
        profit_rate=float(item.get('Profit',item.get('profit',0)) or 0)
        fba=float(item.get('FbaFee',item.get('fba',1)) or 1)
        units=float(item.get('ListingSalesVolumeOfMonth',item.get('units',0)) or 0)
        asin=item.get('Asin',item.get('asin',''))
        if price>0 and fba>0:
            score=profit_rate*units/fba
        else:
            score=-1
        scored.append((score,asin,price,profit_rate,fba))
    except: pass
scored.sort(key=lambda x:x[0], reverse=True)
# 找边界附近高利润但价格低于\$20的产品
edge=[s for s in scored if s[0]>=0 and s[2]<20 and s[3]>0.6]
print(f'边界高利润低价产品 (价格<\$20 但利润率>60%): {len(edge)} 个')
for s in edge[:5]:
    print(f'  {s[1]}: 价格=\${s[2]:.2f} 利润率={s[3]*100:.0f}% FBA=\${s[4]:.2f}')
if len(edge)==0:
    print('  (本类目无符合条件的边界产品)')
print('硬阈值系统(minPrice≥\$20)会将这些产品全部过滤掉。')
" 2>/dev/null
    fi
fi

rm -f /tmp/sf_lw_err.$$
echo "[完成] 结果: $OUTDIR/"
