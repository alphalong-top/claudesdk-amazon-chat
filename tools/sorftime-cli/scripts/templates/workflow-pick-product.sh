#!/bin/bash
# workflow-pick-product.sh — 选品配方
# 从目标类目出发，筛选潜力产品，验证关键词流量
# 用法: ./workflow-pick-product.sh --node-id 3743561 --domain 1 [--top 5] [--output-dir ./pick]

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Platform-adaptive Python detection
detect_python() {
    if command -v python3 &>/dev/null; then
        echo "python3"
    elif command -v python &>/dev/null; then
        echo "python"
    else
        echo ""  # Will fail later with clear message
    fi
}
PYTHON=$(detect_python)
if [ -z "$PYTHON" ]; then
    echo "Error: Python 3 not found. Install Python 3 or use the pure CLI path." >&2
    echo "  macOS: brew install python3" >&2
    echo "  Windows: https://python.org/downloads" >&2
    exit 1
fi

SF_API="$PYTHON ${SCRIPT_DIR}/../sf-api.py"
SF_EXTRACT="$PYTHON ${SCRIPT_DIR}/../sf-extract.py"

NODE_ID=""
DOMAIN=""
TOP=5
OUTDIR="./pick-$(date +%Y%m%d-%H%M%S)"

usage() {
    echo "用法: $0 --node-id <nodeId> --domain <N> [--top <N>] [--output-dir <dir>]"
    exit 1
}

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
    echo "用法: $0 --node-id <nodeId> --domain <N> [--top <N>] [--output-dir <dir>]"
    exit 0
fi

usage_error() {
    usage
}

while [[ $# -gt 0 ]]; do
    case $1 in
        --node-id) NODE_ID="$2"; shift 2 ;;
        --domain) DOMAIN="$2"; shift 2 ;;
        --top) TOP="$2"; shift 2 ;;
        --output-dir) OUTDIR="$2"; shift 2 ;;
        *) usage_error ;;
    esac
done

[[ -z "$NODE_ID" || -z "$DOMAIN" ]] && usage_error

mkdir -p "$OUTDIR"
echo "[选品配方] nodeId=$NODE_ID domain=$DOMAIN top=$TOP outdir=$OUTDIR"

# Helper: run API call, continue on error
call_api() {
    local outfile="$1"
    shift
    if "$SF_API" "$@" > "$outfile" 2>/tmp/sf_pick_err.$$; then
        return 0
    else
        echo "  ⚠️  Step failed (skipping): $(head -1 /tmp/sf_pick_err.$$ 2>/dev/null)" >&2
        return 1
    fi
}

# Step 1: 获取类目 Best Seller
echo "[Step 1/4] 获取类目 Best Seller..."
if call_api "$OUTDIR/category.json" CategoryRequest "{\"nodeId\": \"$NODE_ID\"}" --domain "$DOMAIN"; then
    # Step 2: 提取前 N 个 ASIN
    echo "[Step 2/4] 提取前 $TOP 个 ASIN..."
    ASINS=$(cat "$OUTDIR/category.json" | $SF_EXTRACT --asins --top "$TOP" | $PYTHON -c "
import json,sys
d=json.load(sys.stdin)
print(','.join(d.get('asins',[])))
")
    echo "  ASINs: $ASINS"

    if [ -n "$ASINS" ]; then
        # Step 3: 批量查产品详情
        echo "[Step 3/4] 批量查产品详情..."
        if call_api "$OUTDIR/products.json" ProductRequest "{\"asin\": \"$ASINS\"}" --domain "$DOMAIN"; then
            cat "$OUTDIR/products.json" | $SF_EXTRACT --summary
        fi

        # Step 4: 反查第一个 ASIN 的关键词
        FIRST_ASIN=$(echo "$ASINS" | cut -d',' -f1)
        echo "[Step 4/4] 反查 $FIRST_ASIN 的关键词..."
        if call_api "$OUTDIR/keywords.json" ASINRequestKeywordv2 "{\"asin\": \"$FIRST_ASIN\", \"pageSize\": 50}" --domain "$DOMAIN"; then
            cat "$OUTDIR/keywords.json" | $SF_EXTRACT --keywords --top 10
        fi
    else
        echo "  ⚠️  No ASINs found in category response"
    fi
fi

rm -f /tmp/sf_pick_err.$$
echo "[完成] 结果保存在: $OUTDIR/"
