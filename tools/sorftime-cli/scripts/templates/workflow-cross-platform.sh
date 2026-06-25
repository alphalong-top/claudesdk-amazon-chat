#!/bin/bash
# workflow-cross-platform.sh — 跨平台对比配方
# 同一概念在 Amazon/Shopee/Walmart 三平台对比
# 每个平台的采集是独立的，一个平台的失败不影响其他平台
# 用法: ./workflow-cross-platform.sh --amz-node 3743561 --shopee-node 12345 --walmart-path "Home/..." [--output-dir ./cross]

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
SF_EXTRACT="$PYTHON ${SCRIPT_DIR}/../sf-extract.py"

AMZ_NODE=""
SHOPEE_NODE=""
WALMART_PATH=""
OUTDIR="./cross-$(date +%Y%m%d-%H%M%S)"

usage() {
    echo "用法: $0 --amz-node <id> --shopee-node <id> --walmart-path <path> [--output-dir <dir>]"
    echo ""
    echo "每个平台独立采集，单平台失败不影响其他平台。"
    exit 1
}

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
    echo "用法: $0 --amz-node <id> --shopee-node <id> --walmart-path <path> [--output-dir <dir>]"
    echo ""
    echo "每个平台独立采集，单平台失败不影响其他平台。"
    exit 0
fi

usage_error() {
    usage
}

while [[ $# -gt 0 ]]; do
    case $1 in
        --amz-node) AMZ_NODE="$2"; shift 2 ;;
        --shopee-node) SHOPEE_NODE="$2"; shift 2 ;;
        --walmart-path) WALMART_PATH="$2"; shift 2 ;;
        --output-dir) OUTDIR="$2"; shift 2 ;;
        *) usage_error ;;
    esac
done

[[ -z "$AMZ_NODE" || -z "$SHOPEE_NODE" || -z "$WALMART_PATH" ]] && usage_error

mkdir -p "$OUTDIR"
echo "[跨平台对比] Amazon=$AMZ_NODE Shopee=$SHOPEE_NODE Walmart=$WALMART_PATH"
echo ""

RESULTS_SUMMARY=""

# ── Amazon (independent) ──
echo "[Amazon US] 采集类目数据..."
if $SF_API CategoryRequest "{\"nodeId\": \"$AMZ_NODE\"}" --domain 1 > "$OUTDIR/amz.json" 2>/dev/null; then
    cat "$OUTDIR/amz.json" | $SF_EXTRACT --asins --top 1 2>/dev/null
    RESULTS_SUMMARY="${RESULTS_SUMMARY}Amazon: ✅\n"
else
    echo "  ⚠️  Amazon query failed"
    RESULTS_SUMMARY="${RESULTS_SUMMARY}Amazon: ❌\n"
fi

# ── Shopee (independent) ──
echo "[Shopee VN] 采集类目数据..."
if $SF_API CategoryRequest "{\"nodeId\": \"$SHOPEE_NODE\"}" --domain 201 > "$OUTDIR/shopee.json" 2>/dev/null; then
    echo "  ✅ Shopee data saved"
    RESULTS_SUMMARY="${RESULTS_SUMMARY}Shopee: ✅\n"
else
    echo "  ⚠️  Shopee query failed"
    RESULTS_SUMMARY="${RESULTS_SUMMARY}Shopee: ❌\n"
fi

# ── Walmart (independent) ──
echo "[Walmart US] 采集类目数据..."
if $SF_API CategoryRequest "{\"nodePath\": \"$WALMART_PATH\"}" --domain 21 > "$OUTDIR/walmart.json" 2>/dev/null; then
    echo "  ✅ Walmart data saved"
    RESULTS_SUMMARY="${RESULTS_SUMMARY}Walmart: ✅\n"
else
    echo "  ⚠️  Walmart query failed"
    RESULTS_SUMMARY="${RESULTS_SUMMARY}Walmart: ❌\n"
fi

echo ""
echo "[结果汇总]"
printf "%b" "$RESULTS_SUMMARY"
echo "数据目录: $OUTDIR/"
echo "  对比文件: amz.json / shopee.json / walmart.json"
