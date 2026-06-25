#!/bin/bash
# workflow-competitor-deep.sh — 竞品深挖配方
# 对 5-10 个竞品 ASIN 做全景扫描
# 用法: ./workflow-competitor-deep.sh --asins "B0A,B0B,B0C" --domain 1 [--output-dir ./comp]

set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

detect_python() {
    if command -v python3 &>/dev/null; then echo "python3"
    elif command -v python &>/dev/null; then echo "python"
    else echo ""; fi
}
PYTHON=$(detect_python)
if [ -z "$PYTHON" ]; then
    echo "Error: Python 3 not found." >&2
    exit 1
fi

SF_API="$PYTHON ${SCRIPT_DIR}/../sf-api.py"
SF_BATCH="$PYTHON ${SCRIPT_DIR}/../sf-batch.py"

ASINS=""
DOMAIN=""
OUTDIR="./competitor-$(date +%Y%m%d-%H%M%S)"

usage() {
    echo "用法: $0 --asins \"B0A,B0B,B0C\" --domain <N> [--output-dir <dir>]"
    exit 1
}

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
    echo "用法: $0 --asins \"B0A,B0B,B0C\" --domain <N> [--output-dir <dir>]"
    exit 0
fi

usage_error() {
    usage
}

while [[ $# -gt 0 ]]; do
    case $1 in
        --asins) ASINS="$2"; shift 2 ;;
        --domain) DOMAIN="$2"; shift 2 ;;
        --output-dir) OUTDIR="$2"; shift 2 ;;
        *) usage_error ;;
    esac
done

[[ -z "$ASINS" || -z "$DOMAIN" ]] && usage_error

mkdir -p "$OUTDIR"
echo "[竞品深挖] ASINs=$ASINS domain=$DOMAIN"

# Step 1: 批量查基础信息
echo "[Step 1/3] 批量查基础信息..."
if $SF_API ProductRequest "{\"asin\": \"$ASINS\", \"trend\": 1}" --domain "$DOMAIN" > "$OUTDIR/base.json" 2>/tmp/sf_comp_err.$$; then
    echo "  ✅ base info saved"
else
    echo "  ⚠️  Step 1 failed: $(head -1 /tmp/sf_comp_err.$$)" >&2
fi

# Step 2: 逐个查子体销量（用 sf-batch）
echo "[Step 2/3] 批量查子体销量..."
echo "$ASINS" | tr ',' '\n' > "$OUTDIR/asin_list.txt"
$SF_BATCH AsinSalesVolume --input-file "$OUTDIR/asin_list.txt" --param-field asin \
    --extra-params '{"queryDate":"2026-01-01","queryEndDate":"2026-03-31"}' \
    --domain "$DOMAIN" --output-dir "$OUTDIR/sales/" || \
    echo "  ⚠️  Step 2 had errors (check $OUTDIR/sales/ for details)" >&2

# Step 3: 逐个反查关键词（用 sf-batch）
echo "[Step 3/3] 批量反查关键词..."
$SF_BATCH ASINRequestKeywordv2 --input-file "$OUTDIR/asin_list.txt" --param-field asin \
    --extra-params '{"pageSize":100}' --domain "$DOMAIN" --output-dir "$OUTDIR/keywords/" || \
    echo "  ⚠️  Step 3 had errors (check $OUTDIR/keywords/ for details)" >&2

rm -f /tmp/sf_comp_err.$$
echo "[完成] 结果保存在: $OUTDIR/"
