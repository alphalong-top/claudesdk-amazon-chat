#!/usr/bin/env python3
"""
sf-monitor — monitoring deployment recipe

Register keyword monitoring, verify deployment, extract details.
Saves session metadata for audit trail.
"""

import json
import platform
import sys
import argparse
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _sf_lib import call_api, detect_python


def main():
    parser = argparse.ArgumentParser(
        description="Monitor recipe: register keyword monitoring → verify deployment",
        usage='sf-monitor --keywords "word1,word2" --domain 1 [--area 10041] [--page 3]',
    )
    parser.add_argument("--keywords", required=True, help='Comma-separated keywords, e.g. "water bottle,coffee mug"')
    parser.add_argument("--domain", required=True, help="Site code")
    parser.add_argument("--area", default="10041", help="Zip/area code (default: 10041)")
    parser.add_argument("--page", type=int, default=3, help="Monitor first N pages (default: 3)")
    parser.add_argument("--output-dir", default="./monitor-output", help="Output directory")
    parser.add_argument("--profile", default=None, help="Profile name")
    parser.add_argument(
        "--period",
        default="1,2,3,4,5|3,4|1",
        help='Monitoring period expression (default: "1,2,3,4,5|3,4|1" = weekdays 9-16 hourly)',
    )

    args = parser.parse_args()

    # Create timestamped output directory
    ts = datetime.now().strftime("%Y%m%d-%H%M%S")
    outdir = Path(args.output_dir) / f"monitor_{ts}"
    outdir.mkdir(parents=True, exist_ok=True)

    keyword_list = [w.strip() for w in args.keywords.split(",") if w.strip()]
    if not keyword_list:
        print("[sf-monitor] ❌ Keyword list is empty", file=sys.stderr)
        sys.exit(1)

    print(f"[sf-monitor] Monitor deployment: keywords={keyword_list} domain={args.domain}")
    print(f"[sf-monitor] Output: {outdir}")

    session = {
        "recipe": "sf-monitor",
        "keywords": keyword_list,
        "domain": args.domain,
        "area": args.area,
        "page": args.page,
        "period": args.period,
        "started_at": datetime.now().isoformat(),
        "steps": {},
    }

    # Step 1: Register monitoring tasks
    print("[Step 1/3] Registering monitoring tasks...")
    subscribe = call_api(
        "KeywordBatchSubscription",
        args.domain,
        {
            "keyword": keyword_list,
            "mode": 0,
            "area": args.area,
            "page": args.page,
            "period": args.period,
        },
        args.profile,
    )
    if subscribe.get("_sf_error"):
        print(f"[sf-monitor] ❌ Registration failed: {subscribe['_error']}", file=sys.stderr)
        sys.exit(1)

    with open(outdir / "subscribe.json", "w") as f:
        json.dump(subscribe, f, ensure_ascii=False, indent=2)
    session["steps"]["subscribe"] = "ok"
    print(f"  Registration saved: subscribe.json")

    # Step 2: Query task list (independent — works even if Step 1 had issues)
    print("[Step 2/3] Querying task list...")
    tasks = call_api(
        "KeywordTasks",
        args.domain,
        {"pageIndex": 1, "pageSize": 50},
        args.profile,
    )
    if not tasks.get("_sf_error"):
        with open(outdir / "tasks.json", "w") as f:
            json.dump(tasks, f, ensure_ascii=False, indent=2)
        session["steps"]["tasks"] = "ok"
        print(f"  Task list saved: tasks.json")
    else:
        session["steps"]["tasks"] = f"failed: {tasks['_error']}"
        print(f"  ⚠️  Task list query failed (monitoring may still be active): {tasks['_error']}")

    # Step 3: Guidance
    print("[Step 3/3] Deployment complete")
    print("  Next: Use KeywordBatchScheduleDetail to extract batch details")
    tasks_path = str(outdir / "tasks.json")
    if platform.system() == "Windows":
        print(f"  View tasks: type {tasks_path}")
    else:
        print(f"  View tasks: cat {tasks_path}")

    # Save session metadata
    session["completed_at"] = datetime.now().isoformat()
    with open(outdir / "session.json", "w") as f:
        json.dump(session, f, ensure_ascii=False, indent=2)

    print(f"[sf-monitor] ✅ Results: {outdir}/")


if __name__ == "__main__":
    main()
