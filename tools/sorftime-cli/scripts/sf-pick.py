#!/usr/bin/env python3
"""
sf-pick — product selection recipe

Category → Top N ASINs → product details → keyword lookup
Saves session metadata for audit and recovery.
"""

import json
import sys
import argparse
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _sf_lib import call_api, extract_asins, extract_summary, extract_keywords, detect_python

SCRIPT_DIR = Path(__file__).resolve().parent


def main():
    parser = argparse.ArgumentParser(
        description="Pick recipe: Category → Top N ASINs → details → keywords",
        usage="sf-pick --node-id 3743561 --domain 1 [--top 5] [--output-dir ./pick]",
    )
    parser.add_argument("--node-id", required=True, help="Category nodeId")
    parser.add_argument("--domain", required=True, help="Site code")
    parser.add_argument("--top", type=int, default=5, help="Extract top N ASINs (default: 5)")
    parser.add_argument("--output-dir", default="./pick-output", help="Output directory")
    parser.add_argument("--profile", default=None, help="Profile name")

    args = parser.parse_args()

    # Create timestamped output directory
    ts = datetime.now().strftime("%Y%m%d-%H%M%S")
    outdir = Path(args.output_dir) / f"pick_{ts}"
    outdir.mkdir(parents=True, exist_ok=True)

    print(f"[sf-pick] Pick recipe: nodeId={args.node_id} domain={args.domain} top={args.top}")
    print(f"[sf-pick] Output: {outdir}")

    # Session metadata
    session = {
        "recipe": "sf-pick",
        "node_id": args.node_id,
        "domain": args.domain,
        "top": args.top,
        "started_at": datetime.now().isoformat(),
        "steps": {},
    }

    # Step 1: Category Best Sellers
    print("[Step 1/4] Fetching category Best Sellers...")
    category = call_api("CategoryRequest", args.domain, {"nodeId": args.node_id}, args.profile)
    if category.get("_sf_error"):
        print(f"[sf-pick] ❌ CategoryRequest failed: {category['_error']}", file=sys.stderr)
        sys.exit(1)

    with open(outdir / "category.json", "w") as f:
        json.dump(category, f, ensure_ascii=False, indent=2)
    session["steps"]["category"] = "ok"

    # Step 2: Extract Top N ASINs
    print(f"[Step 2/4] Extracting top {args.top} ASINs...")
    asins = extract_asins(category, args.top)
    if not asins:
        print("[sf-pick] ❌ No ASINs found. Check nodeId.", file=sys.stderr)
        sys.exit(1)

    asin_str = ",".join(asins)
    print(f"  ASINs: {asin_str}")
    session["steps"]["extract_asins"] = {"count": len(asins), "asins": asins}

    # Step 3: Batch product details
    print("[Step 3/4] Fetching product details...")
    products = call_api("ProductRequest", args.domain, {"asin": asin_str}, args.profile)
    if products.get("_sf_error"):
        print(f"[sf-pick] ❌ ProductRequest failed: {products['_error']}", file=sys.stderr)
        sys.exit(1)

    with open(outdir / "products.json", "w") as f:
        json.dump(products, f, ensure_ascii=False, indent=2)
    session["steps"]["products"] = "ok"

    # Print summary
    data = products.get("Data") or products.get("data")
    if isinstance(data, list) and data:
        print(f"  {len(data)} products")
        for p in data[:3]:
            s = extract_summary({"Data": [p]}) if "_raw" not in p else p
            title = p.get("Title") or p.get("title", "N/A")
            price = p.get("SalesPrice") or p.get("Price") or "N/A"
            print(f"    - {p.get('Asin') or p.get('asin')}: {str(title)[:40]}... | ${price}")

    # Step 4: Keyword lookup for first ASIN
    first_asin = asins[0]
    print(f"[Step 4/4] Keyword lookup for {first_asin}...")
    keywords = call_api("ASINRequestKeywordv2", args.domain, {"asin": first_asin, "pageSize": 50}, args.profile)
    if not keywords.get("_sf_error"):
        with open(outdir / "keywords.json", "w") as f:
            json.dump(keywords, f, ensure_ascii=False, indent=2)
        session["steps"]["keywords"] = "ok"

        kdata = keywords.get("Data") or keywords.get("data")
        if isinstance(kdata, list):
            print(f"  {len(kdata)} keywords")
            for k in kdata[:5]:
                kw = (k.get("Keyword") or {})
                kw_text = kw.get("Keyword") if isinstance(kw, dict) else str(kw)
                print(f"    - {kw_text}")

    # Save session metadata
    session["completed_at"] = datetime.now().isoformat()
    with open(outdir / "session.json", "w") as f:
        json.dump(session, f, ensure_ascii=False, indent=2)

    print(f"[sf-pick] ✅ Done. Results: {outdir}/")
    print(f"  category.json / products.json / keywords.json / session.json")


if __name__ == "__main__":
    main()
