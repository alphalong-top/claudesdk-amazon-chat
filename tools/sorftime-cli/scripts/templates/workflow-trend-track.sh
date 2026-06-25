#!/bin/bash
# workflow-trend-track.sh — 趋势追踪配方
# 对指定 nodeId 批量拉取 CategoryTrend 的多个 trendIndex
# 用法: ./workflow-trend-track.sh --node-id 3743561 --domain 1 [--indices "0 3 6"] [--output-dir ./trend]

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

NODE_ID=""
DOMAIN=""
INDICES="0 3 6 28 34"
OUTDIR="./trend-$(date +%Y%m%d-%H%M%S)"
DELAY=0.3

usage() {
    echo "用法: $0 --node-id <nodeId> --domain <N> [--indices \"0 3 6\"] [--output-dir <dir>]"
    exit 1
}

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
    echo "用法: $0 --node-id <nodeId> --domain <N> [--indices \"0 3 6\"] [--output-dir <dir>]"
    exit 0
fi

usage_error() {
    usage
}

while [[ $# -gt 0 ]]; do
    case $1 in
        --node-id) NODE_ID="$2"; shift 2 ;;
        --domain) DOMAIN="$2"; shift 2 ;;
        --indices) INDICES="$2"; shift 2 ;;
        --output-dir) OUTDIR="$2"; shift 2 ;;
        *) usage_error ;;
    esac
done

[[ -z "$NODE_ID" || -z "$DOMAIN" ]] && usage_error

mkdir -p "$OUTDIR"
echo "[趋势追踪] nodeId=$NODE_ID domain=$DOMAIN"
echo "[指标] $INDICES"

SUCCESS_COUNT=0
FAIL_COUNT=0

for idx in $INDICES; do
    echo "  查询 trendIndex=$idx ..."
    if $SF_API CategoryTrend "{\"nodeId\": \"$NODE_ID\", \"trendIndex\": $idx}" --domain "$DOMAIN" > "$OUTDIR/trend_${idx}.json" 2>/dev/null; then
        SUCCESS_COUNT=$((SUCCESS_COUNT + 1))
    else
        echo "    ⚠️  trendIndex=$idx failed (skipping)" >&2
        FAIL_COUNT=$((FAIL_COUNT + 1))
    fi
    sleep "$DELAY"
done

# 合并所有成功获取的趋势数据
echo "[合并] $SUCCESS_COUNT 成功, $FAIL_COUNT 失败"
if [ "$SUCCESS_COUNT" -gt 0 ]; then
    $PYTHON -c "
import json, glob, os
files = sorted(glob.glob('${OUTDIR}/trend_*.json'))
result = {'nodeId': '$NODE_ID', 'domain': '$DOMAIN', 'trends': []}
for f in files:
    try:
        with open(f) as fh:
            d = json.load(fh)
            data = d.get('Data') or d.get('data')
            result['trends'].append({'index': os.path.basename(f).replace('trend_','').replace('.json',''), 'data': data})
    except Exception:
        pass
with open('${OUTDIR}/merged.json', 'w') as fh:
    json.dump(result, fh, ensure_ascii=False, indent=2)
print(f'合并完成: {len(result[\"trends\"])} 个指标 → ${OUTDIR}/merged.json')
"
fi

echo "[完成] 结果保存在: $OUTDIR/"
