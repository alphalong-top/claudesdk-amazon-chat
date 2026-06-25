#!/usr/bin/env python3
"""
sf-api — sorftime CLI wrapper

Delegates to _sf_lib for API calling, JSON parsing, and error checking.
Provides a clean JSON output with automatic error detection and known-issue warnings.

Usage:
  sf-api <Endpoint> '<json-params>' --domain <N> [--profile <name>]
  sf-api ProductRequest '{"asin":"B0CVM8TXHP"}' --domain 1
  sf-api ProductRequest '{"asin":"B0CVM8TXHP"}' --domain 1 --dry-run
  sf-api ProductRequest '{"asin":"B0CVM8TXHP"}' --domain 1 --raw
"""

import argparse
import json
import platform
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _sf_lib import (
    run_sorftime_cmd,
    parse_json_output,
    check_response,
    KNOWN_ISSUES,
    detect_python,
)


def main():
    parser = argparse.ArgumentParser(
        description="sorftime CLI wrapper: clean JSON output, auto error-checking",
        usage="sf-api <Endpoint> '<json-params>' --domain <N> [--profile <name>]",
    )
    parser.add_argument("endpoint", help="API endpoint name (PascalCase)")
    parser.add_argument("params", help="JSON params string (single-quoted)")
    parser.add_argument("--domain", required=True, help="Site code, e.g. 1, 201, 21")
    parser.add_argument("--profile", default=None, help="Profile name")
    parser.add_argument("--raw", action="store_true", help="Output raw CLI response (no parsing)")
    parser.add_argument("--dry-run", action="store_true", help="Preview: print request without executing")

    args = parser.parse_args()

    # Known-issue warning
    if args.endpoint in KNOWN_ISSUES:
        issue = KNOWN_ISSUES[args.endpoint]
        print(
            f"[sf-api] ⚠️  {args.endpoint} known limitation: {issue['msg']}",
            file=sys.stderr,
        )

    # --dry-run: preview mode
    if args.dry_run:
        print("[DRY-RUN] Preview mode — no API call made")
        print(f"[DRY-RUN] Endpoint : {args.endpoint}")
        print(f"[DRY-RUN] Domain   : {args.domain}")
        if args.profile:
            print(f"[DRY-RUN] Profile  : {args.profile}")
        try:
            parsed = json.loads(args.params)
            print(f"[DRY-RUN] Params   :")
            print(json.dumps(parsed, ensure_ascii=False, indent=2))
        except json.JSONDecodeError:
            print(f"[DRY-RUN] Params   : {args.params} (⚠️  not valid JSON)")
        import shutil
        cli_name = "sorftime.cmd" if shutil.which("sorftime.cmd") else "sorftime"
        cmd_parts = [cli_name, "api", args.endpoint, args.params, "--domain", args.domain]
        if args.profile:
            cmd_parts.extend(["--profile", args.profile])
        print(f"[DRY-RUN] Command  : {' '.join(cmd_parts)}")
        sys.exit(0)

    # Execute
    returncode, stdout, stderr = run_sorftime_cmd(
        args.endpoint, args.params, args.domain, args.profile
    )

    if returncode != 0:
        print(f"[sf-api] CLI execution failed: {stderr.strip()}", file=sys.stderr)
        sys.exit(returncode)

    # --raw: output unprocessed
    if args.raw:
        print(stdout)
        sys.exit(0)

    # Parse and validate
    json_str = parse_json_output(stdout)

    try:
        data = json.loads(json_str)
    except json.JSONDecodeError as e:
        print(f"[sf-api] JSON parse failed: {e}", file=sys.stderr)
        print(f"[sf-api] Raw output:\n{stdout}", file=sys.stderr)
        sys.exit(1)

    # Handle gzip+base64 encoded responses
    if isinstance(data, str):
        print(
            "[sf-api] Response is gzip+base64 encoded. Pipe through sf-decode.py to decode.",
            file=sys.stderr,
        )
        print(json.dumps(data, ensure_ascii=False, indent=2))
        sys.exit(0)

    # Check business error code
    ok = check_response(data, args.endpoint)

    # Output clean JSON
    print(json.dumps(data, ensure_ascii=False, indent=2))

    if not ok:
        sys.exit(1)


if __name__ == "__main__":
    main()
