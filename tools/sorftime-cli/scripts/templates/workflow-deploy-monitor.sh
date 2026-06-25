#!/bin/bash
# workflow-deploy-monitor.sh — 监控部署配方
# 注册关键词监控、验证部署、提取详情
# 用法: ./workflow-deploy-monitor.sh --keywords "word1,word2" --domain 1 [--area 10041] [--page 3]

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

KEYWORDS=""
DOMAIN=""
AREA="10041"
PAGE=3
PERIOD="1,2,3,4,5|3,4|1"
OUTDIR="./monitor-$(date +%Y%m%d-%H%M%S)"

usage() {
    echo "用法: $0 --keywords \"word1,word2\" --domain <N> [--area <zip>] [--page <N>]"
    exit 1
}

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
    echo "用法: $0 --keywords \"word1,word2\" --domain <N> [--area <zip>] [--page <N>]"
    exit 0
fi

usage_error() {
    usage
}

while [[ $# -gt 0 ]]; do
    case $1 in
        --keywords) KEYWORDS="$2"; shift 2 ;;
        --domain) DOMAIN="$2"; shift 2 ;;
        --area) AREA="$2"; shift 2 ;;
        --page) PAGE="$2"; shift 2 ;;
        --output-dir) OUTDIR="$2"; shift 2 ;;
        *) usage_error ;;
    esac
done

[[ -z "$KEYWORDS" || -z "$DOMAIN" ]] && usage_error

mkdir -p "$OUTDIR"
echo "[监控部署] keywords=$KEYWORDS domain=$DOMAIN area=$AREA page=$PAGE"

# 构造 JSON 数组
KEYWORD_JSON=$(echo "$KEYWORDS" | $PYTHON -c "
import json,sys
words = [w.strip() for w in sys.stdin.read().split(',') if w.strip()]
print(json.dumps(words))
")

# Step 1: 注册监控任务
echo "[Step 1/3] 注册监控任务..."
if $SF_API KeywordBatchSubscription \
    "{\"keyword\": $KEYWORD_JSON, \"mode\": 0, \"area\": \"$AREA\", \"page\": $PAGE, \"period\": \"$PERIOD\"}" \
    --domain "$DOMAIN" > "$OUTDIR/subscribe.json" 2>/tmp/sf_mon_err.$$; then
    echo "  ✅ 注册完成"
    # Check if subscription was successful
    SUB_CODE=$($PYTHON -c "import json; d=json.load(open('$OUTDIR/subscribe.json')); print(d.get('Code', d.get('code', '?')))" 2>/dev/null || echo "?")
    if [ "$SUB_CODE" != "0" ] && [ "$SUB_CODE" != "?" ]; then
        echo "  ⚠️  注册返回 Code=$SUB_CODE，请检查 subscribe.json"
    fi
else
    echo "  ⚠️  Step 1 failed: $(head -1 /tmp/sf_mon_err.$$)" >&2
fi

# Step 2: 查询任务列表（独立于 Step 1 成功与否）
echo "[Step 2/3] 查询任务列表..."
if $SF_API KeywordTasks "{\"pageIndex\": 1, \"pageSize\": 50}" --domain "$DOMAIN" > "$OUTDIR/tasks.json" 2>/tmp/sf_mon_err.$$; then
    echo "  ✅ 任务列表已保存"
else
    echo "  ⚠️  Step 2 failed: $(head -1 /tmp/sf_mon_err.$$)" >&2
fi

# Step 3: 提取最近一次批次的详细数据
echo "[Step 3/3] 如需提取任务详情，使用 taskId 手动调用:"
echo "  $PYTHON ${SCRIPT_DIR}/../sf-api.py KeywordBatchScheduleDetail '{\"taskId\":\"<ID>\"}' --domain $DOMAIN"

rm -f /tmp/sf_mon_err.$$
echo "[完成] 结果保存在: $OUTDIR/"
