#!/usr/bin/env python3
"""
sf-batch — batch query tool with checkpoint/resume

Reads IDs from a file, calls any Sorftime endpoint for each ID,
with automatic retry, rate limiting, checkpoint/resume, and session audit.

Usage:
  # Basic batch query
  sf-batch ProductRequest --input-file asins.txt --param-field asin --domain 1

  # Resume from checkpoint
  sf-batch ProductRequest --input-file asins.txt --param-field asin --domain 1 \\
      --resume ./sf-batch-output/session_xxx/checkpoint.json

  # Auto-resume latest incomplete session
  sf-batch ProductRequest --input-file asins.txt --param-field asin --domain 1 \\
      --resume-latest ./sf-batch-output/

  # Retry failed items from a completed session
  sf-batch ProductRequest --input-file asins.txt --param-field asin --domain 1 \\
      --resume ./sf-batch-output/session_xxx/checkpoint.json --retry-failed

  # Combine all results into a single file
  sf-batch ProductRequest --input-list "B0X1,B0X2" --param-field asin --domain 1 --combine
"""

import argparse
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _sf_lib import call_api, call_api_paged, safe_filename
from _sf_session import (
    init_session,
    load_checkpoint,
    mark_item,
    finalize_session,
    find_resumable_sessions,
)


def read_ids(input_file=None, input_list=None):
    """Read IDs from file or comma-separated list."""
    if input_file:
        with open(input_file) as f:
            return [line.strip() for line in f if line.strip()]
    elif input_list:
        return [x.strip() for x in input_list.split(",") if x.strip()]
    return []


def build_params(item_id, param_field, extra_params):
    """Build the params dict for a single API call."""
    return {**extra_params, param_field: item_id}


def main():
    parser = argparse.ArgumentParser(
        description="Batch query Sorftime API with checkpoint/resume",
        usage="sf-batch <Endpoint> --input-file ids.txt --param-field asin --domain 1 [options]",
    )
    parser.add_argument("endpoint", help="API endpoint name (PascalCase)")
    parser.add_argument("--input-file", help="File with one ID per line")
    parser.add_argument("--input-list", help="Comma-separated ID list (alternative to --input-file)")
    parser.add_argument("--param-field", required=True, help="JSON field name for the ID, e.g. asin/keyword/productId")
    parser.add_argument("--domain", required=True, help="Site code")
    parser.add_argument("--profile", default=None, help="Profile name")
    parser.add_argument("--extra-params", default="{}", help='Additional JSON params, e.g. \'{"queryDate":"2026-01-01"}\'')
    parser.add_argument("--output-dir", default="./sf-batch-output", help="Parent output directory (session subdir created inside)")
    parser.add_argument("--delay", type=float, default=0.2, help="Delay between requests in seconds (default: 0.2)")
    parser.add_argument("--auto-page", action="store_true", help="Auto-paginate: merge all pages for list endpoints")
    parser.add_argument("--max-pages", type=int, default=50, help="Max pages for auto-page (default: 50)")
    parser.add_argument("--combine", action="store_true", help="Combine all results into results_summary.json")

    # Resume & recovery
    parser.add_argument("--resume", help="Resume from a checkpoint file")
    parser.add_argument("--resume-latest", help="Resume the latest incomplete session in this output dir")
    parser.add_argument("--retry-failed", action="store_true", help="Also retry previously failed items on resume")

    # Output control
    parser.add_argument("--quiet", action="store_true", help="Suppress per-item progress output")

    args = parser.parse_args()

    # Read IDs
    ids = read_ids(args.input_file, args.input_list)
    if not ids:
        print("[sf-batch] Error: no IDs provided. Use --input-file or --input-list.", file=sys.stderr)
        sys.exit(1)

    # Parse extra params
    try:
        extra = json.loads(args.extra_params)
    except json.JSONDecodeError:
        print(f"[sf-batch] Error: --extra-params is not valid JSON: {args.extra_params}", file=sys.stderr)
        sys.exit(1)

    outdir = Path(args.output_dir)

    # ── Resume logic ───────────────────────────────────────────
    checkpoint = None
    session_dir = None
    resume_failed_only = False

    if args.resume_latest:
        sessions = find_resumable_sessions(str(outdir), args.endpoint)
        if not sessions:
            print(f"[sf-batch] No resumable sessions found in {outdir}. Starting fresh.", file=sys.stderr)
        else:
            s = sessions[0]
            print(f"[sf-batch] Found resumable session: {s['session_id']}")
            print(f"  Progress: {s['completed']} done, {s['failed']} failed, {s['pending']} pending / {s['total']} total")
            args.resume = s["checkpoint_path"]

    if args.resume:
        checkpoint = load_checkpoint(args.resume)
        session_dir = Path(checkpoint["session_dir"])
        print(f"[sf-batch] Resuming session {checkpoint['session_id']}")
        print(f"  Progress: {len(checkpoint['completed'])} done, {len(checkpoint['failed'])} failed, {len(checkpoint['pending'])} pending / {checkpoint['total_items']} total")

        if args.retry_failed and checkpoint["failed"]:
            # Move failed items back to pending
            retry_ids = [f["id"] for f in checkpoint["failed"]]
            checkpoint["pending"] = retry_ids + checkpoint["pending"]
            checkpoint["failed"] = []
            print(f"  --retry-failed: {len(retry_ids)} previously failed items re-queued")
            resume_failed_only = True

        if not checkpoint["pending"]:
            print("[sf-batch] No pending items. Session is already complete.", file=sys.stderr)
            # Print summary
            print(f"  Success: {len(checkpoint['completed'])}, Failed: {len(checkpoint['failed'])}")
            sys.exit(0)

        ids = checkpoint["pending"]
        # Restore params from checkpoint
        extra = checkpoint.get("extra_params", extra)
        args.param_field = checkpoint.get("param_field", args.param_field)

    # ── Init new session (if not resuming) ─────────────────────
    if session_dir is None:
        session_id = init_session(
            output_dir=outdir,
            endpoint=args.endpoint,
            domain=args.domain,
            params={
                "param_field": args.param_field,
                "extra_params": extra,
                "delay": args.delay,
                "auto_page": args.auto_page,
            },
            total_items=len(ids),
            profile=args.profile,
            param_field=args.param_field,
            extra_params=extra,
        )
        session_dir = outdir / f"session_{session_id}"

        # Init new checkpoint
        checkpoint = {
            "session_id": session_id,
            "session_dir": str(session_dir.absolute()),
            "endpoint": args.endpoint,
            "domain": args.domain,
            "profile": args.profile,
            "param_field": args.param_field,
            "extra_params": extra,
            "started_at": checkpoint.get("started_at") if checkpoint else None,
            "last_updated": None,
            "total_items": len(ids),
            "current_seq": 0,
            "completed": [],
            "failed": [],
            "pending": ids,
            "status": "running",
        }

    results_dir = session_dir / "results"
    results_dir.mkdir(exist_ok=True)

    # ── Main loop ──────────────────────────────────────────────
    success = len(checkpoint["completed"])
    failed = len(checkpoint["failed"])
    start_seq = len(checkpoint["completed"]) + len(checkpoint["failed"])

    if not args.quiet:
        action = "Resuming" if args.resume else "Starting"
        print(f"[sf-batch] {action} batch: {args.endpoint}, {len(ids)} items, domain={args.domain}")
        print(f"[sf-batch] Output: {session_dir}")

    for idx, item_id in enumerate(ids):
        seq = start_seq + idx + 1
        t0 = time.time()

        params = build_params(item_id, args.param_field, extra)

        # Execute API call (with retry from _sf_lib)
        if args.auto_page:
            data = call_api_paged(
                args.endpoint, args.domain, params,
                args.profile, args.delay, args.max_pages, quiet=args.quiet,
            )
        else:
            data = call_api(
                args.endpoint, args.domain, params,
                args.profile, quiet=args.quiet,
            )

        elapsed = time.time() - t0

        # Save result
        safe_id = safe_filename(item_id)
        out_file = results_dir / f"{safe_id}.json"
        with open(out_file, "w") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)

        if data.get("_sf_error"):
            failed += 1
            err = data.get("_error", "unknown error")
            mark_item(session_dir, checkpoint, item_id, "failed", seq, error=err, elapsed=elapsed)
            if not args.quiet:
                print(f"  [{seq}/{checkpoint['total_items']}] ❌ {item_id}: {err}")
        else:
            success += 1
            mark_item(session_dir, checkpoint, item_id, "success", seq, elapsed=elapsed, result_file=str(out_file))
            if not args.quiet:
                code = data.get("Code") or data.get("code")
                code_str = f" (Code={code})" if code and code != 0 else ""
                print(f"  [{seq}/{checkpoint['total_items']}] ✅ {item_id}{code_str}")

        # Rate limit
        if idx < len(ids) - 1:
            time.sleep(args.delay)

    # ── Finalize ────────────────────────────────────────────────
    summary = {
        "total": checkpoint["total_items"],
        "success": success,
        "failed": failed,
        "session_id": checkpoint["session_id"],
        "output_dir": str(session_dir.absolute()),
    }
    finalize_session(session_dir, checkpoint, summary)

    # Combine results if requested
    if args.combine:
        all_results = {}
        for f in sorted(results_dir.glob("*.json")):
            if f.name in ("summary.json", "sf_batch_summary.json"):
                continue
            try:
                with open(f) as fh:
                    all_results[f.stem] = json.load(fh)
            except (json.JSONDecodeError, OSError):
                pass
        combined_file = session_dir / "results_summary.json"
        with open(combined_file, "w") as f:
            json.dump(all_results, f, ensure_ascii=False, indent=2)
        print(f"[sf-batch] Combined results: {combined_file}")

    print(f"[sf-batch] Done: {success} success, {failed} failed")
    print(f"[sf-batch] Session: {session_dir}")
    if failed > 0:
        failed_file = session_dir / "failed_ids.txt"
        print(f"[sf-batch] Failed IDs: {failed_file}")
        print(f"[sf-batch] To retry: sf-batch {args.endpoint} --input-file asins.txt --param-field {args.param_field} --domain {args.domain} --resume {session_dir / 'checkpoint.json'} --retry-failed")


if __name__ == "__main__":
    main()
