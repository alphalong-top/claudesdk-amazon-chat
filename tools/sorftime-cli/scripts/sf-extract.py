#!/usr/bin/env python3
"""
sf-extract — extract common fields from Sorftime JSON responses

Delegates to _sf_lib for extraction logic. Outputs normalized field
names (camelCase) alongside _raw original fields so agents can use
either convention without hunting through PascalCase API responses.

Usage:
  sf-api ProductRequest '{"asin":"B0X"}' --domain 1 | sf-extract --summary
  sf-api CategoryRequest '{"nodeId":"3743561"}' --domain 1 | sf-extract --asins --top 10
  sf-api ASINRequestKeywordv2 '{"asin":"B0X"}' --domain 1 | sf-extract --keywords --top 10
  sf-api AsinSalesVolume '{"asin":"B0X"}' --domain 1 | sf-extract --sales-trend
"""

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _sf_lib import (
    extract_asins,
    extract_summary,
    extract_keywords,
    extract_sales_trend,
)


def main():
    parser = argparse.ArgumentParser(
        description="Extract common fields from Sorftime JSON (stdin)",
        usage="sf-api ... | sf-extract [--summary] [--asins] [--keywords] [--sales-trend]",
    )
    parser.add_argument("--asins", action="store_true", help="Extract ASIN list")
    parser.add_argument("--summary", action="store_true", help="Extract core product metrics (normalized names + _raw)")
    parser.add_argument("--keywords", action="store_true", help="Extract top N keywords")
    parser.add_argument("--sales-trend", action="store_true", help="Extract sub-ASIN sales time series")
    parser.add_argument("--top", type=int, default=10, help="Limit results (default: 10)")

    args = parser.parse_args()

    raw = sys.stdin.read()
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as e:
        print(f"[sf-extract] JSON parse failed: {e}", file=sys.stderr)
        sys.exit(1)

    if not isinstance(data, dict):
        print(f"[sf-extract] Input is not a JSON object (got {type(data).__name__})", file=sys.stderr)
        sys.exit(1)

    # Check for error responses
    code = data.get("Code") if "Code" in data else data.get("code")
    if code and code != 0 and code != 11:
        msg = data.get("Message") or data.get("message") or "unknown"
        print(f"[sf-extract] Warning: API returned Code={code}: {msg}", file=sys.stderr)
        # Continue anyway — caller may want to see what's available

    result = {}
    mode_count = sum([args.asins, args.summary, args.keywords, args.sales_trend])

    if mode_count == 0:
        # Default: extract summary
        args.summary = True

    if args.asins:
        result["asins"] = extract_asins(data, args.top)
    if args.summary:
        result["summary"] = extract_summary(data)
    if args.keywords:
        result["keywords"] = extract_keywords(data, args.top)
    if args.sales_trend:
        result["salesTrend"] = extract_sales_trend(data)

    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
