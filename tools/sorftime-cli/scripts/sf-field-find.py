#!/usr/bin/env python3
"""
sf-field-find — Sorftime API field discovery tool

Discover what fields an endpoint actually returns, fuzzy-search for
field names, snapshot/diff for drift detection, and generate alias
table drafts.

Usage:
  # Show field tree for an endpoint
  sf-field-find ProductRequest --domain 1 --asin B0CVM8TXHP

  # Fuzzy search for fields by keyword
  sf-field-find --search "price"

  # Search within a specific endpoint
  sf-field-find --search "sale" --endpoint ProductRequest

  # Save a field snapshot for later comparison
  sf-field-find ProductRequest --domain 1 --snapshot --output-dir ./snapshots/

  # Compare current fields against a saved snapshot
  sf-field-find ProductRequest --domain 1 --diff ./snapshots/ProductRequest_20260515.json

  # Generate alias table draft from live API
  sf-field-find --generate-aliases --domain 1 --output resources/_field_aliases_draft.md
"""

import argparse
import json
import os
import sys
from datetime import datetime
from pathlib import Path

# Import shared library from same directory
sys.path.insert(0, str(Path(__file__).resolve().parent))
from _sf_lib import (
    call_api,
    discover_fields,
    search_field,
    detect_python,
    ESTIMATED_SIZES,
    CRITICAL_FIELDS,
)


def print_field_tree(data: dict, endpoint: str):
    """Pretty-print the field tree of an API response."""
    d = data.get("Data") or data.get("data")

    # Top-level fields
    print(f"\n{endpoint} response structure:")
    for key in data:
        if key in ("_sf_error", "_sf_encoded", "_sf_raw_string", "_sf_batch_pages"):
            continue
        val = data[key]
        type_str = type(val).__name__
        if isinstance(val, dict):
            print(f"  {key}: dict ({len(val)} keys)")
        elif isinstance(val, list):
            print(f"  {key}: list ({len(val)} items)")
        elif isinstance(val, str):
            preview = val[:80] + "..." if len(val) > 80 else val
            print(f"  {key}: string = {preview!r}")
        else:
            print(f"  {key}: {type_str} = {val}")

    # Data field details
    if isinstance(d, dict):
        print(f"\n  Data fields ({len(d)} keys):")
        for key, val in d.items():
            type_str = type(val).__name__
            if isinstance(val, (dict, list)):
                summary = f"({len(val)} items)" if isinstance(val, list) else f"({len(val)} keys)"
                print(f"    {key}: {type_str} {summary}")
            elif isinstance(val, str):
                preview = val[:60] + "..." if len(val) > 60 else val
                print(f"    {key}: string = {preview!r}")
            else:
                print(f"    {key}: {type_str} = {val}")

        # Check for list of objects
        for key, val in d.items():
            if isinstance(val, list) and len(val) > 0 and isinstance(val[0], dict):
                print(f"\n  {key}[0] fields ({len(val[0])} keys per item):")
                for sub_key, sub_val in val[0].items():
                    st = type(sub_val).__name__
                    if isinstance(sub_val, (dict, list)):
                        sz = f"({len(sub_val)} items)" if isinstance(sub_val, list) else f"({len(sub_val)} keys)"
                        print(f"      {sub_key}: {st} {sz}")
                    elif isinstance(sub_val, str):
                        pv = sub_val[:50] + "..." if len(sub_val) > 50 else sub_val
                        print(f"      {sub_key}: string = {pv!r}")
                    else:
                        print(f"      {sub_key}: {st} = {sub_val}")
                break  # Only show first item

    elif isinstance(d, list) and len(d) > 0:
        print(f"\n  Data is a list ({len(d)} items)")
        if isinstance(d[0], dict):
            print(f"  Data[0] fields ({len(d[0])} keys):")
            for key, val in d[0].items():
                st = type(val).__name__
                if isinstance(val, str):
                    pv = val[:60] + "..." if len(val) > 60 else val
                    print(f"    {key}: string = {pv!r}")
                elif isinstance(val, (dict, list)):
                    sz = f"({len(val)} items)" if isinstance(val, list) else f"({len(val)} keys)"
                    print(f"    {key}: {st} {sz}")
                else:
                    print(f"    {key}: {st} = {val}")
        elif isinstance(d[0], list):
            print(f"  Data[0] is a list of {len(d[0])} items: {d[0][:5]}")

    # All field paths
    fields = discover_fields(data)
    print(f"\n  → {len(fields)} unique field paths (max depth 4)")

    # Size info
    est = ESTIMATED_SIZES.get(endpoint, {})
    if est:
        print(f"  → Estimated size: {est.get('est_bytes', '?')} bytes, ~{est.get('est_tokens', '?')} tokens")

    # Critical fields hint
    crit = CRITICAL_FIELDS.get(endpoint, [])
    if crit:
        print(f"  → Critical fields: {', '.join(crit[:8])}{'...' if len(crit) > 8 else ''}")


def handle_search(args):
    """Handle --search mode: fuzzy search for fields."""
    results = search_field(args.search, args.endpoint)
    if not results:
        print(f"No fields matching '{args.search}' found.")
        if args.endpoint:
            print(f"Try without --endpoint to search across all endpoints.")
        else:
            print(f"Try calling the endpoint directly to discover fields:")
            print(f"  {detect_python()} {Path(__file__).name} <Endpoint> --domain 1 --asin <test_asin>")
        return

    print(f"\nFields matching '{args.search}':")
    print(f"{'Keyword':<20} {'Field':<35} {'Endpoint':<25} {'Score':<6}")
    print("-" * 86)
    for r in results[:20]:
        print(f"{r['keyword']:<20} {r['field']:<35} {r['endpoint']:<25} {r['score']:<6}")


def handle_snapshot(args):
    """Handle --snapshot mode: save current field structure."""
    result = call_api(args.endpoint, args.domain, _build_params(args), args.profile, quiet=True)
    if result.get("_sf_error"):
        print(f"Error: {result['_error']}", file=sys.stderr)
        sys.exit(1)

    fields = discover_fields(result)
    snapshot = {
        "endpoint": args.endpoint,
        "domain": args.domain,
        "captured_at": datetime.now().isoformat(),
        "field_count": len(fields),
        "fields": fields,
        "response_code": result.get("Code") or result.get("code"),
    }

    outdir = Path(args.output_dir) if args.output_dir else Path("./field-snapshots")
    outdir.mkdir(parents=True, exist_ok=True)
    date_str = datetime.now().strftime("%Y%m%d_%H%M%S")
    outfile = outdir / f"{args.endpoint}_{date_str}.json"

    with open(outfile, "w") as f:
        json.dump(snapshot, f, ensure_ascii=False, indent=2)

    print(f"Snapshot saved: {outfile}")
    print(f"  Fields: {len(fields)}")
    print(f"  Later compare with: sf-field-find {args.endpoint} --domain {args.domain} --diff {outfile}")


def handle_diff(args):
    """Handle --diff mode: compare current fields against a snapshot."""
    snapshot_path = Path(args.diff)
    if not snapshot_path.exists():
        print(f"Error: snapshot file not found: {snapshot_path}", file=sys.stderr)
        sys.exit(1)

    with open(snapshot_path) as f:
        snapshot = json.load(f)

    old_fields = set(snapshot.get("fields", []))
    old_date = snapshot.get("captured_at", "unknown")

    result = call_api(args.endpoint, args.domain, _build_params(args), args.profile, quiet=True)
    if result.get("_sf_error"):
        print(f"Error: {result['_error']}", file=sys.stderr)
        sys.exit(1)

    new_fields = set(discover_fields(result))

    added = new_fields - old_fields
    removed = old_fields - new_fields
    unchanged = old_fields & new_fields
    renamed = []

    # Heuristic rename detection: if a field was removed and a similar one added,
    # it might be a rename
    for old_f in list(removed):
        old_base = old_f.split(".")[-1]
        for new_f in list(added):
            new_base = new_f.split(".")[-1]
            if old_base.lower() == new_base.lower() and old_base != new_base:
                renamed.append((old_f, new_f))
                removed.discard(old_f)
                added.discard(new_f)
                break

    print(f"\n{args.endpoint} field changes (snapshot from {old_date}):")
    if not added and not removed and not renamed:
        print("  No changes detected.")
        return

    for f in sorted(added):
        print(f"  + {f}  (NEW)")
    for f in sorted(removed):
        print(f"  - {f}  (REMOVED)")
    for old, new in renamed:
        print(f"  ~ {old} → {new}  (RENAMED)")

    print(f"\nSummary: +{len(added)} new, -{len(removed)} removed, ~{len(renamed)} renamed, ={len(unchanged)} unchanged")


def handle_generate_aliases(args):
    """Handle --generate-aliases mode: generate alias table draft from live API."""
    endpoints_to_sample = [
        ("ProductRequest", {"asin": "B0CVM8TXHP"}, "1"),
        ("CategoryRequest", {"nodeId": "3743561"}, "1"),
        ("KeywordRequest", {"keyword": "water bottle"}, "1"),
        ("ASINRequestKeywordv2", {"asin": "B0CVM8TXHP"}, "1"),
        ("AsinSalesVolume", {"asin": "B0CVM8TXHP"}, "1"),
        ("KeywordQuery", {"pattern": {"keyword": "water"}, "pageIndex": 1, "pageSize": 5}, "1"),
    ]

    output_path = Path(args.output) if args.output else Path("resources/_field_aliases_draft.md")
    output_path.parent.mkdir(parents=True, exist_ok=True)

    lines = []
    lines.append("# Sorftime API 字段别名映射表（自动生成草稿）")
    lines.append(f"> 生成时间: {datetime.now().isoformat()}")
    lines.append(f"> 生成方式: sf-field-find --generate-aliases --domain {args.domain}")
    lines.append("> ⚠️ 此文件基于实时 API 响应自动生成，人工审核后替换 _field_aliases.md")
    lines.append("")

    for endpoint, params, domain in endpoints_to_sample:
        lines.append(f"## {endpoint}")
        lines.append("")
        lines.append("| 实际字段名 | 类型 | 说明 |")
        lines.append("|-----------|------|------|")

        result = call_api(endpoint, domain, params, quiet=True)
        if result.get("_sf_error"):
            lines.append(f"| ⚠️ 接口调用失败 | — | {result.get('_error', 'unknown')} |")
            lines.append("")
            continue

        d = result.get("Data") or result.get("data") or {}
        if isinstance(d, dict):
            # If there's a nested list (like Products), sample the first item
            for list_key in ("Products", "List", "Items", "Records"):
                if list_key in d and isinstance(d[list_key], list) and len(d[list_key]) > 0:
                    if isinstance(d[list_key][0], dict):
                        for key, val in d[list_key][0].items():
                            lines.append(f"| `{key}` | {type(val).__name__} | |")
                    break
            else:
                # No nested list, show top-level Data keys
                for key, val in d.items():
                    if isinstance(val, (dict, list)):
                        continue  # Skip nested structures in draft
                    lines.append(f"| `{key}` | {type(val).__name__} | |")

        elif isinstance(d, list) and len(d) > 0 and isinstance(d[0], dict):
            for key, val in d[0].items():
                lines.append(f"| `{key}` | {type(val).__name__} | |")

        lines.append("")

    with open(output_path, "w") as f:
        f.write("\n".join(lines))

    print(f"Alias draft written to: {output_path}")
    print("Review and rename to _field_aliases.md when ready.")


def _build_params(args) -> dict:
    """Build API params from CLI arguments."""
    params = {}
    if args.asin:
        params["asin"] = args.asin
    if args.node_id:
        params["nodeId"] = args.node_id
    if args.keyword:
        params["keyword"] = args.keyword
    if args.page_size:
        params["pageSize"] = args.page_size
    if args.extra_params:
        try:
            params.update(json.loads(args.extra_params))
        except json.JSONDecodeError:
            print(f"Warning: --extra-params is not valid JSON: {args.extra_params}", file=sys.stderr)
    return params


def main():
    parser = argparse.ArgumentParser(
        description="Sorftime API field discovery tool",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  sf-field-find ProductRequest --domain 1 --asin B0CVM8TXHP
  sf-field-find --search "price"
  sf-field-find --search "sale" --endpoint ProductRequest
  sf-field-find ProductRequest --domain 1 --snapshot --output-dir ./snapshots/
  sf-field-find ProductRequest --domain 1 --diff ./snapshots/ProductRequest_20260515.json
  sf-field-find --generate-aliases --domain 1
        """,
    )
    parser.add_argument("endpoint", nargs="?", help="API endpoint name (PascalCase)")
    parser.add_argument("--domain", default="1", help="Site code (default: 1 = Amazon US)")
    parser.add_argument("--profile", default=None, help="Profile name")
    parser.add_argument("--asin", help="Test ASIN for product endpoints")
    parser.add_argument("--node-id", help="Test nodeId for category endpoints")
    parser.add_argument("--keyword", help="Test keyword for keyword endpoints")
    parser.add_argument("--page-size", type=int, default=5, help="Page size for test query (default: 5)")
    parser.add_argument("--extra-params", help='Additional JSON params, e.g. \'{"trend":2}\'')

    # Modes
    parser.add_argument("--search", help="Fuzzy search for fields by keyword")
    parser.add_argument("--endpoint-filter", dest="endpoint_filter", help="Filter --search to a specific endpoint")
    parser.add_argument("--snapshot", action="store_true", help="Save current field structure as snapshot")
    parser.add_argument("--diff", help="Compare current fields against a saved snapshot file")
    parser.add_argument("--generate-aliases", action="store_true", help="Generate alias table draft from live API")
    parser.add_argument("--output-dir", default=None, help="Output directory for snapshot")
    parser.add_argument("--output", default=None, help="Output file for --generate-aliases")

    args = parser.parse_args()

    # Route to mode
    if args.search:
        # Override endpoint for search
        args.endpoint = args.endpoint_filter
        handle_search(args)
        return

    if args.generate_aliases:
        handle_generate_aliases(args)
        return

    if not args.endpoint:
        parser.error("endpoint is required (unless using --search or --generate-aliases)")

    if args.snapshot:
        handle_snapshot(args)
        return

    if args.diff:
        handle_diff(args)
        return

    # Default: show field tree
    params = _build_params(args)
    if not params:
        print("Warning: no test params provided. Some endpoints may return errors without params.", file=sys.stderr)
        print("Use --asin, --node-id, --keyword, or --extra-params to provide test data.", file=sys.stderr)

    result = call_api(args.endpoint, args.domain, params, args.profile)

    if result.get("_sf_error"):
        print(f"API call failed: {result['_error']}", file=sys.stderr)
        if "_raw" in result:
            print(f"Raw output: {result['_raw'][:500]}", file=sys.stderr)
        sys.exit(1)

    if result.get("_sf_encoded"):
        print(f"Response is gzip+base64 encoded. Pipe through sf-decode.py to view fields.")
        print(f"  sf-field-find {args.endpoint} ... | {detect_python()} sf-decode.py")
        return

    print_field_tree(result, args.endpoint)


if __name__ == "__main__":
    main()
