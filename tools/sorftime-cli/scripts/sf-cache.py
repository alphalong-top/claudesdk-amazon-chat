#!/usr/bin/env python3
"""
sf-cache — large dataset persistence & on-demand query tool

Problem: Some Sorftime endpoints return massive data (CategoryTree can be
10MB / 250K tokens). Loading this into a model's context wastes tokens and
can cause context overflow.

Solution: sf-cache fetches large datasets with a script, persists them as
structured local JSON, and provides query commands so the model can look up
specific information without ever loading the full dataset.

Usage:
  # Fetch and cache CategoryTree for Amazon US
  sf-cache fetch CategoryTree --domain 1

  # Search cached tree for a keyword
  sf-cache query CategoryTree "Kitchen"

  # Show the path from root to a specific node
  sf-cache path CategoryTree 3743561

  # List children of a node
  sf-cache children CategoryTree 3743561

  # Show node details
  sf-cache info CategoryTree 3743561

  # Show cache status
  sf-cache status

  # Update (re-fetch) a cached dataset
  sf-cache update CategoryTree --domain 1

  # List all cached datasets
  sf-cache list
"""

import argparse
import json
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _sf_lib import call_api, detect_python

# Default cache directory
CACHE_DIR = Path(__file__).resolve().parent.parent / "cache"

# Datasets that are good candidates for caching (large, slowly-changing)
CACHEABLE = {
    "CategoryTree": {
        "description": "Full category tree (large, slowly-changing)",
        "endpoint": "CategoryTree",
        "params": {"nodeId": "0"},
        "est_size": "10KB-1MB",
        "refresh_hint": "Re-fetch when new categories are added (monthly or on-demand)",
    },
    "KeywordExtends": {
        "description": "Keyword extension suggestions",
        "endpoint": "KeywordExtends",
        "est_size": "5KB-50KB",
        "refresh_hint": "Re-fetch per keyword as needed",
    },
}


def get_cache_path(dataset_name: str, domain: str) -> Path:
    """Return the cache file path for a dataset+domain combination."""
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    return CACHE_DIR / f"{dataset_name}_domain{domain}.json"


def get_meta_path(dataset_name: str, domain: str) -> Path:
    """Return the metadata file path."""
    return CACHE_DIR / f"{dataset_name}_domain{domain}.meta.json"


def fetch_dataset(dataset_name: str, domain: str, profile: str = None) -> dict:
    """Fetch a dataset from the API and cache it locally."""
    config = CACHEABLE.get(dataset_name)
    if not config:
        print(f"[sf-cache] Unknown dataset: {dataset_name}", file=sys.stderr)
        print(f"  Known datasets: {', '.join(CACHEABLE.keys())}", file=sys.stderr)
        sys.exit(1)

    print(f"[sf-cache] Fetching {dataset_name} (domain={domain})...")
    print(f"[sf-cache] Estimated size: {config['est_size']}")

    t0 = time.time()
    result = call_api(
        config["endpoint"],
        domain,
        config["params"],
        profile,
        quiet=True,
    )

    if result.get("_sf_error"):
        print(f"[sf-cache] ❌ Fetch failed: {result['_error']}", file=sys.stderr)
        sys.exit(1)

    elapsed = time.time() - t0

    # Save data
    cache_path = get_cache_path(dataset_name, domain)
    with open(cache_path, "w") as f:
        json.dump(result, f, ensure_ascii=False)

    file_size = cache_path.stat().st_size

    # Save metadata
    meta = {
        "dataset": dataset_name,
        "domain": domain,
        "endpoint": config["endpoint"],
        "fetched_at": datetime.now(timezone.utc).isoformat(),
        "elapsed_seconds": round(elapsed, 1),
        "file_size_bytes": file_size,
        "file_size_human": _human_size(file_size),
        "response_code": result.get("Code") or result.get("code"),
    }
    with open(get_meta_path(dataset_name, domain), "w") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)

    print(f"[sf-cache] ✅ Cached: {cache_path}")
    print(f"[sf-cache]    Size: {_human_size(file_size)}, Fetched in {elapsed:.1f}s")
    return result


def load_cache(dataset_name: str, domain: str) -> dict:
    """Load a cached dataset. Exits with error if not cached."""
    cache_path = get_cache_path(dataset_name, domain)
    if not cache_path.exists():
        print(f"[sf-cache] No cache for {dataset_name} (domain={domain})", file=sys.stderr)
        print(f"  Run: sf-cache fetch {dataset_name} --domain {domain}", file=sys.stderr)
        sys.exit(1)

    with open(cache_path) as f:
        return json.load(f)


# ── Query helpers for CategoryTree ─────────────────────────────────

def _flatten_tree(nodes: list, parent_path: str = "") -> list[dict]:
    """Flatten a CategoryTree node hierarchy into a searchable list."""
    result = []
    if not isinstance(nodes, list):
        return result

    for node in nodes:
        if not isinstance(node, dict):
            continue
        node_id = node.get("nodeId") or node.get("id") or ""
        node_name = node.get("nodeName") or node.get("name") or ""
        current_path = f"{parent_path} > {node_name}" if parent_path else node_name

        result.append({
            "nodeId": str(node_id),
            "name": node_name,
            "path": current_path,
            "hasChildren": node.get("hasChildren", len(node.get("children", [])) > 0),
        })

        # Recurse into children
        children = node.get("children") or node.get("Children") or []
        result.extend(_flatten_tree(children, current_path))

    return result


def _get_data_list(data: dict) -> list:
    """Extract the tree node list from a cached response."""
    d = data.get("Data") or data.get("data")
    if isinstance(d, dict):
        for key in ("children", "Children", "Categories", "categories", "nodes"):
            if key in d and isinstance(d[key], list):
                return d[key]
        # Maybe Data itself has nodeId (single node)
        return [d] if d.get("nodeId") else []
    if isinstance(d, list):
        return d
    return []


def query_cache(dataset_name: str, domain: str, keyword: str):
    """Search cached dataset for nodes matching a keyword."""
    data = load_cache(dataset_name, domain)
    nodes = _get_data_list(data)

    if not nodes:
        print("[sf-cache] No tree nodes found in cache.")
        return

    flat = _flatten_tree(nodes)

    # Search
    keyword_lower = keyword.lower()
    matches = [
        n for n in flat
        if keyword_lower in n["name"].lower() or keyword_lower in n["nodeId"].lower()
    ]

    if not matches:
        # Fuzzy: try partial word matching
        for n in flat:
            name_lower = n["name"].lower()
            score = 0
            if keyword_lower == name_lower:
                score = 100
            elif keyword_lower in name_lower:
                score = 70
            else:
                kw_words = set(keyword_lower.split())
                name_words = set(name_lower.split())
                overlap = kw_words & name_words
                if overlap:
                    score = 30 + len(overlap) * 10
            if score > 0:
                n["_score"] = score
                matches.append(n)

        matches.sort(key=lambda x: x.get("_score", 0), reverse=True)

    if matches:
        print(f"\nFound {len(matches)} matches for '{keyword}':")
        print(f"{'nodeId':<15} {'name':<40} {'path'}")
        print("-" * 100)
        for m in matches[:30]:
            path = m["path"] if len(m["path"]) < 80 else "..." + m["path"][-77:]
            print(f"{m['nodeId']:<15} {m['name']:<40} {path}")
        if len(matches) > 30:
            print(f"  ... and {len(matches) - 30} more matches")
    else:
        print(f"No matches found for '{keyword}'.")


def show_path(dataset_name: str, domain: str, node_id: str):
    """Show the full path from root to a specific node."""
    data = load_cache(dataset_name, domain)
    nodes = _get_data_list(data)
    flat = _flatten_tree(nodes)

    match = None
    for n in flat:
        if n["nodeId"] == node_id:
            match = n
            break

    if match:
        print(f"nodeId: {match['nodeId']}")
        print(f"name:   {match['name']}")
        print(f"path:   {match['path']}")
        print(f"hasChildren: {match['hasChildren']}")
    else:
        print(f"Node {node_id} not found in cache.")
        # Suggest similar
        for n in flat:
            if node_id[:4] in n["nodeId"]:
                print(f"  Similar: {n['nodeId']} — {n['name']}")


def show_children(dataset_name: str, domain: str, node_id: str):
    """List direct children of a node."""
    data = load_cache(dataset_name, domain)

    def _find_children(nodes: list, target: str) -> list:
        for node in nodes:
            if not isinstance(node, dict):
                continue
            nid = str(node.get("nodeId") or node.get("id") or "")
            if nid == target:
                children = node.get("children") or node.get("Children") or []
                return children
            children = node.get("children") or node.get("Children") or []
            result = _find_children(children, target)
            if result:
                return result
        return []

    nodes = _get_data_list(data)
    children = _find_children(nodes, node_id)

    if children:
        print(f"Children of {node_id}:")
        for c in children:
            nid = c.get("nodeId") or c.get("id") or "?"
            name = c.get("nodeName") or c.get("name") or "?"
            has_kids = c.get("hasChildren", bool(c.get("children")))
            print(f"  {nid}: {name} {'[+]' if has_kids else ''}")
    else:
        print(f"Node {node_id} has no children in cache (or not found).")


def show_node_info(dataset_name: str, domain: str, node_id: str):
    """Show detailed info for a single node."""
    data = load_cache(dataset_name, domain)

    def _find_node(nodes: list, target: str):
        for node in nodes:
            if not isinstance(node, dict):
                continue
            nid = str(node.get("nodeId") or node.get("id") or "")
            if nid == target:
                return node
            children = node.get("children") or node.get("Children") or []
            result = _find_node(children, target)
            if result:
                return result
        return None

    nodes = _get_data_list(data)
    node = _find_node(nodes, node_id)

    if node:
        print(f"Node Details:")
        for k, v in node.items():
            if k == "children":
                print(f"  {k}: [{len(v)} children]" if isinstance(v, list) else f"  {k}: {v}")
            elif isinstance(v, (list, dict)):
                print(f"  {k}: {type(v).__name__} ({len(v)} items)" if isinstance(v, list) else f"  {k}: {type(v).__name__}")
            else:
                print(f"  {k}: {v}")

        # Show path
        flat = _flatten_tree(nodes)
        for n in flat:
            if n["nodeId"] == node_id:
                print(f"  fullPath: {n['path']}")
                break
    else:
        print(f"Node {node_id} not found.")


def show_status():
    """Show status of all cached datasets."""
    if not CACHE_DIR.exists() or not list(CACHE_DIR.glob("*.json")):
        print("No cached datasets.")
        print("Fetch one: sf-cache fetch CategoryTree --domain 1")
        return

    print(f"{'Dataset':<20} {'Domain':<8} {'Size':<10} {'Fetched':<22} {'Age'}")
    print("-" * 80)

    now = datetime.now(timezone.utc)
    for meta_file in sorted(CACHE_DIR.glob("*.meta.json")):
        try:
            meta = json.loads(meta_file.read_text())
        except (json.JSONDecodeError, OSError):
            continue

        dataset = meta.get("dataset", "?")
        domain = meta.get("domain", "?")
        size = meta.get("file_size_human", "?")
        fetched = meta.get("fetched_at", "?")[:19]

        # Calculate age
        try:
            fetched_dt = datetime.fromisoformat(meta["fetched_at"])
            age_seconds = (now - fetched_dt).total_seconds()
            if age_seconds < 3600:
                age = f"{int(age_seconds / 60)}m ago"
            elif age_seconds < 86400:
                age = f"{int(age_seconds / 3600)}h ago"
            else:
                age = f"{int(age_seconds / 86400)}d ago"
        except Exception:
            age = "?"

        print(f"{dataset:<20} {str(domain):<8} {size:<10} {fetched:<22} {age}")


def _human_size(bytes_val: int) -> str:
    """Convert bytes to human-readable string."""
    for unit in ("B", "KB", "MB", "GB"):
        if bytes_val < 1024:
            return f"{bytes_val:.1f} {unit}"
        bytes_val /= 1024
    return f"{bytes_val:.1f} TB"


def main():
    parser = argparse.ArgumentParser(
        description="Large dataset persistence & on-demand query tool",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  sf-cache fetch CategoryTree --domain 1          # Fetch & cache category tree
  sf-cache query CategoryTree "Kitchen"            # Search cached tree
  sf-cache path CategoryTree 3743561               # Show path to a node
  sf-cache children CategoryTree 3743561           # List child nodes
  sf-cache info CategoryTree 3743561               # Show node details
  sf-cache status                                  # Show all cached datasets
  sf-cache update CategoryTree --domain 1          # Re-fetch & update cache
  sf-cache list                                    # List cacheable datasets
        """,
    )
    sub = parser.add_subparsers(dest="command", help="Command")

    # fetch
    p_fetch = sub.add_parser("fetch", help="Fetch and cache a dataset")
    p_fetch.add_argument("dataset", help="Dataset name, e.g. CategoryTree")
    p_fetch.add_argument("--domain", required=True, help="Site code")
    p_fetch.add_argument("--profile", default=None, help="Profile name")

    # update
    p_update = sub.add_parser("update", help="Re-fetch and update cached dataset")
    p_update.add_argument("dataset", help="Dataset name")
    p_update.add_argument("--domain", required=True, help="Site code")
    p_update.add_argument("--profile", default=None, help="Profile name")

    # query
    p_query = sub.add_parser("query", help="Search cached dataset for keyword")
    p_query.add_argument("dataset", help="Dataset name")
    p_query.add_argument("keyword", help="Keyword to search for")
    p_query.add_argument("--domain", default="1", help="Site code (default: 1)")

    # path
    p_path = sub.add_parser("path", help="Show full path from root to node")
    p_path.add_argument("dataset", help="Dataset name")
    p_path.add_argument("node_id", help="Node ID")
    p_path.add_argument("--domain", default="1", help="Site code (default: 1)")

    # children
    p_children = sub.add_parser("children", help="List child nodes")
    p_children.add_argument("dataset", help="Dataset name")
    p_children.add_argument("node_id", help="Node ID")
    p_children.add_argument("--domain", default="1", help="Site code (default: 1)")

    # info
    p_info = sub.add_parser("info", help="Show detailed node info")
    p_info.add_argument("dataset", help="Dataset name")
    p_info.add_argument("node_id", help="Node ID")
    p_info.add_argument("--domain", default="1", help="Site code (default: 1)")

    # status
    sub.add_parser("status", help="Show all cached datasets")

    # list
    sub.add_parser("list", help="List cacheable datasets")

    args = parser.parse_args()

    if not args.command:
        parser.print_help()
        sys.exit(1)

    if args.command == "fetch":
        fetch_dataset(args.dataset, args.domain, args.profile)
    elif args.command == "update":
        fetch_dataset(args.dataset, args.domain, args.profile)
    elif args.command == "query":
        query_cache(args.dataset, args.domain, args.keyword)
    elif args.command == "path":
        show_path(args.dataset, args.domain, args.node_id)
    elif args.command == "children":
        show_children(args.dataset, args.domain, args.node_id)
    elif args.command == "info":
        show_node_info(args.dataset, args.domain, args.node_id)
    elif args.command == "status":
        show_status()
    elif args.command == "list":
        print("Cacheable datasets:")
        for name, config in CACHEABLE.items():
            print(f"  {name}: {config['description']}")
            print(f"         Size: {config['est_size']}, Refresh: {config['refresh_hint']}")
            print()


if __name__ == "__main__":
    main()
