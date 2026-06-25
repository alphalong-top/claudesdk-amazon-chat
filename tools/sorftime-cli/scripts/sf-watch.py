#!/usr/bin/env python3
"""
sf-watch — async task polling tool

Polls async status endpoints (ProductReviewsCollectionStatusQuery,
ProductRealtimeRequestStatusQuery, etc.) until task completion or timeout.

Saves taskId to a file so it can be recovered if polling is interrupted.
Uses _sf_lib for API calls with automatic retry on transient errors.
"""

import argparse
import json
import platform
import sys
import time
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _sf_lib import call_api


def is_task_ready(data: dict, endpoint: str) -> bool:
    """Check if an async task has completed."""
    d = data.get("data") or data.get("Data")
    if d is None:
        return False

    if isinstance(d, dict):
        status = d.get("Status")
        if status is not None:
            return str(status).lower() in ("completed", "done", "success", "1", "true")

        if "Update" in d:
            return True

        for key in ("Products", "List", "Items", "Records"):
            if key in d and isinstance(d[key], list) and len(d[key]) > 0:
                return True

    elif isinstance(d, list) and len(d) > 0:
        return True

    return False


def save_task_state(endpoint, domain, params_dict, profile, output_dir):
    """Save task tracking info so it can be recovered after interruption."""
    state = {
        "endpoint": endpoint,
        "domain": domain,
        "params": params_dict,
        "profile": profile,
        "saved_at": datetime.now().isoformat(),
    }
    outdir = Path(output_dir)
    outdir.mkdir(parents=True, exist_ok=True)
    state_file = outdir / "sf_watch_task.json"
    with open(state_file, "w") as f:
        json.dump(state, f, ensure_ascii=False, indent=2)
    return state_file


def main():
    parser = argparse.ArgumentParser(
        description="Poll async Sorftime API task until completion",
        usage="sf-watch <StatusQueryEndpoint> '<json-params>' --domain <N> [--interval 5] [--timeout 300]",
    )
    parser.add_argument("endpoint", help="Status query endpoint, e.g. ProductReviewsCollectionStatusQuery")
    parser.add_argument("params", help="JSON params string (must include taskId)")
    parser.add_argument("--domain", required=True, help="Site code")
    parser.add_argument("--profile", default=None, help="Profile name")
    parser.add_argument("--interval", type=int, default=5, help="Polling interval in seconds (default: 5, min: 2)")
    parser.add_argument("--timeout", type=int, default=300, help="Timeout in seconds (default: 300)")
    parser.add_argument("--quiet", action="store_true", help="Quiet mode: only output final result")
    parser.add_argument("--output-dir", default="./sf-watch-output", help="Directory to save task state for recovery")

    args = parser.parse_args()

    # Parse params
    try:
        params_dict = json.loads(args.params)
    except json.JSONDecodeError as e:
        print(f"[sf-watch] Error: params is not valid JSON: {e}", file=sys.stderr)
        sys.exit(1)

    # Save task state for recovery
    task_file = save_task_state(
        args.endpoint, args.domain, params_dict, args.profile, args.output_dir
    )

    interval = max(args.interval, 2)
    elapsed = 0
    attempt = 0
    last_result = None

    if not args.quiet:
        print(f"[sf-watch] Polling {args.endpoint}, interval={interval}s, timeout={args.timeout}s")
        print(f"[sf-watch] Task state saved: {task_file}")
        task_id = params_dict.get("taskId") or params_dict.get("queryDate") or "unknown"
        print(f"[sf-watch] Task ID: {task_id}")

    while elapsed < args.timeout:
        attempt += 1

        result = call_api(
            args.endpoint, args.domain, params_dict,
            args.profile, quiet=args.quiet,
        )

        last_result = result

        if result.get("_sf_error"):
            err = result.get("_error", "unknown")
            if not args.quiet:
                print(f"  [{attempt}] ❌ {err}")
            # Continue polling on transient errors; abort on auth/quota errors
            code = result.get("_code")
            if code in (4, 97, 98):
                print(json.dumps(result, ensure_ascii=False, indent=2))
                print(f"[sf-watch] Non-retryable error (code={code}). Aborting.", file=sys.stderr)
                sys.exit(1)
        elif is_task_ready(result, args.endpoint):
            if not args.quiet:
                print(f"  [{attempt}] ✅ Task ready ({elapsed}s elapsed)")
            print(json.dumps(result, ensure_ascii=False, indent=2))
            sys.exit(0)
        else:
            if not args.quiet:
                print(f"  [{attempt}] ⏳ Task in progress... ({elapsed}s)")

        time.sleep(interval)
        elapsed += interval

    # Timeout
    if not args.quiet:
        quote = '"' if platform.system() == "Windows" else "'"
        print(f"[sf-watch] ⚠️  Timeout ({args.timeout}s). Task may still be running.")
        print(f'[sf-watch] To resume: sf-watch {args.endpoint} {quote}{args.params}{quote} --domain {args.domain}')
        print(f"[sf-watch] Task state file: {task_file}")
    if last_result:
        print(json.dumps(last_result, ensure_ascii=False, indent=2))
    sys.exit(2)


if __name__ == "__main__":
    main()
