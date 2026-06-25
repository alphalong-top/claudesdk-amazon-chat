#!/usr/bin/env python3
"""
sf-check — environment preflight & alias validation tool

Checks: profile configuration, domain connectivity, endpoint availability,
and validates field alias table against live API responses.

Usage:
  sf-check profile                          # Check CLI + profile setup
  sf-check domain 1                         # Test domain connectivity
  sf-check endpoint ProductRequest          # Test single endpoint
  sf-check all                              # Test all endpoints
  sf-check --validate-aliases               # Validate field alias table
  sf-check --ci all                         # CI mode: JSON output
"""

import json
import sys
import argparse
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _sf_lib import (
    run_sorftime_cmd,
    parse_json_output,
    call_api,
    KNOWN_ISSUES,
    ENCODED_ENDPOINTS,
    FIELD_ALIASES,
)

CI_MODE = False
CI_RESULTS = []


def ci_log(entry: dict):
    if CI_MODE:
        CI_RESULTS.append(entry)


def print_msg(msg: str, file=None):
    if not CI_MODE:
        print(msg, file=file)


# Lightweight smoke test params for each endpoint
SMOKE_TESTS: dict = {
    "CategoryTree": ('{"nodeId": "0"}', 1),
    "CategoryRequest": ('{"nodeId": "3743561"}', 1),
    "ProductRequest": ('{"asin": "B0CVM8TXHP"}', 1),
    "ProductQuery": ('{"query": 1, "queryType": 2, "pattern": "3743561"}', 1),
    "AsinSalesVolume": ('{"asin": "B0CVM8TXHP"}', 1),
    "ProductVariationHistory": ('{"asin": "B0CVM8TXHP"}', 1),
    "ProductTrend": ('{"asin": "B0CVM8TXHP"}', 1),
    "ProductReviewsCollection": ('{"asin": "B0CVM8TXHP", "mode": 0, "onlyPurchase": 0, "page": 1}', 1),
    "ProductReviewsCollectionStatusQuery": ('{"asin": "B0CVM8TXHP", "update": 24}', 1),
    "ProductReviewsQuery": ('{"asin": "B0CVM8TXHP"}', 1),
    "ProductRealtimeRequest": ('{"asin": "B0CVM8TXHP"}', 1),
    "ProductRealtimeRequestStatusQuery": ('{"queryDate": "2026-04-01"}', 1),
    "SimilarProductRealtimeRequestStatusQuery": ('{"Update": 24}', 1),
    "SimilarProductRealtimeRequestCollection": ('{"page": 1}', 1),
    "KeywordQuery": ('{"pattern": {"keyword": "water"}, "pageIndex": 1, "pageSize": 20}', 1),
    "KeywordRequest": ('{"keyword": "water bottle"}', 1),
    "KeywordSearchResults": ('{"keyword": "water bottle"}', 1),
    "KeywordSearchResultTrend": ('{"keyword": "water bottle"}', 1),
    "KeywordExtends": ('{"keyword": "water bottle"}', 1),
    "CategoryRequestKeyword": ('{"nodeid": "3743561"}', 1),
    "ASINRequestKeywordv2": ('{"asin": "B0CVM8TXHP"}', 1),
    "KeywordProductRanking": ('{"keyword": "water bottle"}', 1),
    "ASINKeywordRanking": ('{"keyword": "water bottle", "ASIN": "B0CVM8TXHP"}', 1),
    "FavoriteKeyword": ('{"keyword": "test"}', 1),
    "GetFavoriteKeyword": ('{"page": 1}', 1),
    "KeywordTasks": ('{"pageIndex": 1, "pageSize": 10}', 1),
    "ShopRequest": ('{"shopId": "12345"}', 201),
    "ProductTrendRequest": ('{"productId": "12345678"}', 21),
    "ProductSalesVolume": ('{"productId": "12345678"}', 21),
    "ProductRequestKeywordv2": ('{"productId": "12345678"}', 21),
}


def check_profile():
    rc, stdout, stderr = run_sorftime_cmd("whoami", "{}", "1")
    if rc != 0:
        print_msg(f"❌ Profile not configured or sorftime CLI not installed")
        print_msg(f"   {stderr.strip()}")
        ci_log({"type": "profile", "status": "error", "detail": stderr.strip()})
        return False
    print_msg(f"✅ Current profile: {stdout.strip()}")
    ci_log({"type": "profile", "status": "ok", "detail": stdout.strip()})
    return True


def check_domain(domain: str):
    result = call_api("CategoryTree", domain, {"nodeId": "0"}, quiet=True)
    if result.get("_sf_error"):
        print_msg(f"❌ domain={domain} connectivity test failed: {result['_error']}")
        ci_log({"type": "domain", "domain": domain, "status": "error", "detail": result["_error"]})
        return False
    if result.get("_sf_encoded"):
        print_msg(f"⚠️  domain={domain} returned encoded data, but connectivity OK")
        ci_log({"type": "domain", "domain": domain, "status": "ok", "detail": "encoded, connectivity OK"})
        return True
    code = result.get("Code") if "Code" in result else result.get("code")
    if code == 0:
        print_msg(f"✅ domain={domain} connectivity OK")
        ci_log({"type": "domain", "domain": domain, "status": "ok"})
        return True
    else:
        msg = result.get("Message") or result.get("message") or "unknown"
        print_msg(f"⚠️  domain={domain} returned Code={code}: {msg}")
        ci_log({"type": "domain", "domain": domain, "status": "warning", "detail": f"Code={code}"})
        return False


def check_endpoint(endpoint: str):
    test = SMOKE_TESTS.get(endpoint)
    if test is None:
        print_msg(f"⏭️  {endpoint}: no test params, skipped")
        ci_log({"type": "endpoint", "endpoint": endpoint, "status": "skipped"})
        return None

    params_str, domain = test
    params_dict = json.loads(params_str)
    result = call_api(endpoint, str(domain), params_dict, quiet=True)

    if result.get("_sf_error"):
        err = result.get("_error", "")
        code = result.get("_code", "")
        if endpoint in KNOWN_ISSUES:
            issue = KNOWN_ISSUES[endpoint]
            print_msg(f"⚠️  {endpoint}: known limitation — {issue['msg']}")
            ci_log({"type": "endpoint", "endpoint": endpoint, "status": "known_issue", "detail": issue["msg"]})
            return None
        print_msg(f"❌ {endpoint}: {err}")
        ci_log({"type": "endpoint", "endpoint": endpoint, "status": "error", "detail": err})
        return False

    if result.get("_sf_encoded"):
        print_msg(f"✅ {endpoint}: OK (gzip+base64 encoded)")
        ci_log({"type": "endpoint", "endpoint": endpoint, "status": "ok", "detail": "encoded"})
        return True

    code = result.get("Code") if "Code" in result else result.get("code")
    msg = result.get("Message") or result.get("message") or ""

    if code == 0 or code == 11:
        status = "OK (no data)" if code == 11 else "OK"
        print_msg(f"✅ {endpoint}: {status}")
        ci_log({"type": "endpoint", "endpoint": endpoint, "status": "ok", "detail": status})
        return True
    elif code == 4:
        print_msg(f"⚠️  {endpoint}: quota/balance issue ({msg})")
        ci_log({"type": "endpoint", "endpoint": endpoint, "status": "warning", "detail": f"quota: {msg}"})
        return True
    else:
        print_msg(f"❌ {endpoint}: Code={code}, {msg}")
        ci_log({"type": "endpoint", "endpoint": endpoint, "status": "error", "detail": f"Code={code}, {msg}"})
        return False


def check_all():
    print_msg(f"[sf-check] Testing {len(SMOKE_TESTS)} endpoints...")
    ok = 0
    fail = 0
    skip = 0
    for endpoint in sorted(SMOKE_TESTS.keys()):
        result = check_endpoint(endpoint)
        if result is True:
            ok += 1
        elif result is False:
            fail += 1
        else:
            skip += 1

    print_msg(f"\nSummary: ✅ {ok} OK, ❌ {fail} errors, ⏭️  {skip} skipped")
    return fail == 0


def validate_aliases():
    """Validate that field aliases in _field_aliases.md match live API responses."""
    print_msg("[sf-check] Validating field aliases against live API...")

    # Map of endpoint -> test params for validation
    test_endpoints = {
        "ProductRequest": ("1", {"asin": "B0CVM8TXHP"}),
        "CategoryRequest": ("1", {"nodeId": "3743561"}),
        "KeywordRequest": ("1", {"keyword": "water bottle"}),
        "ASINRequestKeywordv2": ("1", {"asin": "B0CVM8TXHP"}),
        "AsinSalesVolume": ("1", {"asin": "B0CVM8TXHP"}),
    }

    valid = 0
    stale = 0
    new_fields = 0
    errors = 0

    for endpoint, (domain, params) in test_endpoints.items():
        result = call_api(endpoint, domain, params, quiet=True)
        if result.get("_sf_error"):
            print_msg(f"  ⚠️  {endpoint}: API call failed, skipping validation")
            errors += 1
            continue

        # Get actual fields from response
        d = result.get("Data") or result.get("data") or {}
        actual_fields = set()
        if isinstance(d, dict):
            actual_fields.update(d.keys())
            # Also check nested list first item
            for list_key in ("Products", "List", "Items", "Records"):
                if list_key in d and isinstance(d[list_key], list) and len(d[list_key]) > 0:
                    if isinstance(d[list_key][0], dict):
                        actual_fields.update(d[list_key][0].keys())
                    break

        # Get aliased fields for this endpoint
        aliased_fields = set()
        for alias_key, (field_name, ep_pattern) in FIELD_ALIASES.items():
            if ep_pattern == "*" or ep_pattern == endpoint:
                aliased_fields.add(field_name)

        # Compare
        for af in aliased_fields:
            if af in actual_fields:
                valid += 1
            else:
                print_msg(f"  ❌ {endpoint}.{af}: aliased field NOT in API response (stale)")
                stale += 1

        # Check for new fields not in aliases
        for af in sorted(actual_fields):
            if af not in aliased_fields and not af.startswith("_"):
                # Only report if it looks like a data field (not metadata)
                if af not in ("Code", "code", "Message", "message", "RequestId", "requestId"):
                    print_msg(f"  ⚠️  {endpoint}.{af}: NEW field, not in alias table")
                    new_fields += 1

    print_msg(f"\nAlias validation: ✅ {valid} valid, ❌ {stale} stale, ⚠️  {new_fields} new fields not in table")
    if errors:
        print_msg(f"  ({errors} endpoints could not be validated)")
    return stale == 0


def main():
    parser = argparse.ArgumentParser(
        description="Sorftime environment preflight & alias validation",
        usage="sf-check profile | sf-check domain <N> | sf-check endpoint <Name> | sf-check all | sf-check --validate-aliases",
    )
    parser.add_argument("command", nargs="?", choices=["profile", "domain", "endpoint", "all"])
    parser.add_argument("arg", nargs="?", help="Domain code or endpoint name")
    parser.add_argument("--ci", action="store_true", help="CI mode: JSON output, non-zero exit on failure")
    parser.add_argument("--validate-aliases", action="store_true", help="Validate field alias table against live API")

    args = parser.parse_args()

    global CI_MODE
    CI_MODE = args.ci

    if args.validate_aliases:
        success = validate_aliases()
        if CI_MODE:
            print(json.dumps({"results": CI_RESULTS, "overall_ok": success}, ensure_ascii=False, indent=2))
        if not success:
            sys.exit(1)
        return

    if not args.command:
        parser.error("command required: profile, domain, endpoint, or all")

    success = True

    if args.command == "profile":
        success = check_profile()
    elif args.command == "domain":
        if not args.arg:
            print("[sf-check] Usage: sf-check domain <N>", file=sys.stderr)
            sys.exit(1)
        success = check_domain(args.arg)
    elif args.command == "endpoint":
        if not args.arg:
            print("[sf-check] Usage: sf-check endpoint <Name>", file=sys.stderr)
            sys.exit(1)
        result = check_endpoint(args.arg)
        success = result is not False
    elif args.command == "all":
        success = check_all()

    if CI_MODE:
        print(json.dumps({"results": CI_RESULTS, "overall_ok": success}, ensure_ascii=False, indent=2))

    if not success:
        sys.exit(1)


if __name__ == "__main__":
    main()
