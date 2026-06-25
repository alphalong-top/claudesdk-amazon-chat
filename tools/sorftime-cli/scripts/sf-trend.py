#!/usr/bin/env python3
"""
sf-trend — trend tracking recipe

Batch-fetch CategoryTrend for multiple trendIndex values, merge output.
Supports checkpoint mode: skips already-fetched indices on re-run.
"""

import json
import sys
import time
import argparse
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _sf_lib import call_api, detect_python


def main():
    parser = argparse.ArgumentParser(
        description="Trend recipe: batch-fetch CategoryTrend for multiple indices",
        usage='sf-trend --node-id 3743561 --domain 1 [--indices "0 3 6"]',
    )
    parser.add_argument("--node-id", required=True, help="Category nodeId")
    parser.add_argument("--domain", required=True, help="Site code")
    parser.add_argument(
        "--indices",
        default="0 3 6 28 34",
        help='Trend indices, space-separated (default: "0 3 6 28 34")',
    )
    parser.add_argument("--output-dir", default="./trend-output", help="Output directory")
    parser.add_argument("--profile", default=None, help="Profile name")
    parser.add_argument("--delay", type=float, default=0.3, help="Delay between requests (default: 0.3)")

    args = parser.parse_args()

    # Create timestamped output directory
    ts = datetime.now().strftime("%Y%m%d-%H%M%S")
    outdir = Path(args.output_dir) / f"trend_{ts}"
    outdir.mkdir(parents=True, exist_ok=True)

    indices = args.indices.strip().split()
    print(f"[sf-trend] Trend tracking: nodeId={args.node_id} domain={args.domain}")
    print(f"[sf-trend] Indices: {indices}")
    print(f"[sf-trend] Output: {outdir}")

    session = {
        "recipe": "sf-trend",
        "node_id": args.node_id,
        "domain": args.domain,
        "indices": indices,
        "started_at": datetime.now().isoformat(),
        "results": {},
    }

    all_trends = []
    success = 0
    failed = 0

    for idx in indices:
        # Checkpoint: skip if already fetched
        out_file = outdir / f"trend_{idx}.json"
        if out_file.exists():
            print(f"  trendIndex={idx} (cached, skipping)")
            try:
                with open(out_file) as f:
                    cached = json.load(f)
                data = cached.get("Data") or cached.get("data")
                all_trends.append({"trendIndex": int(idx), "data": data})
                success += 1
                continue
            except (json.JSONDecodeError, OSError):
                pass  # Corrupted, re-fetch

        print(f"  trendIndex={idx} ...")
        result = call_api(
            "CategoryTrend",
            args.domain,
            {"nodeId": args.node_id, "trendIndex": int(idx)},
            args.profile,
        )
        if result.get("_sf_error"):
            print(f"    ⚠️  Failed: {result['_error']}")
            session["results"][idx] = f"failed: {result['_error']}"
            failed += 1
        else:
            data = result.get("Data") or result.get("data")
            all_trends.append({"trendIndex": int(idx), "data": data})

            with open(out_file, "w") as f:
                json.dump(result, f, ensure_ascii=False, indent=2)
            session["results"][idx] = "ok"
            success += 1

        time.sleep(args.delay)

    # Merge all trends
    merged = {
        "nodeId": args.node_id,
        "domain": args.domain,
        "captured_at": datetime.now().isoformat(),
        "trends": all_trends,
    }

    merged_file = outdir / "merged.json"
    with open(merged_file, "w") as f:
        json.dump(merged, f, ensure_ascii=False, indent=2)

    # Save session metadata
    session["completed_at"] = datetime.now().isoformat()
    session["summary"] = {"success": success, "failed": failed, "total": len(indices)}
    with open(outdir / "session.json", "w") as f:
        json.dump(session, f, ensure_ascii=False, indent=2)

    print(f"[sf-trend] ✅ Done: {success} success, {failed} failed")
    print(f"  Merged: {merged_file}")
    print(f"  Individual: {outdir}/trend_*.json")


if __name__ == "__main__":
    main()
