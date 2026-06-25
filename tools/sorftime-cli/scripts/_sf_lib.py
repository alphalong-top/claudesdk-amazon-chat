#!/usr/bin/env python3
"""
_sf_lib — Sorftime CLI shared library
Single source of truth for: API calling, JSON parsing, retry, field extraction,
volume estimation, field search. Imported by all sf-*.py scripts.

Zero external dependencies. Python 3.9+ stdlib only.
"""

import json
import os
import platform
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path
from typing import Optional

# ── Platform Detection ─────────────────────────────────────────────

_python_cache: Optional[str] = None


def detect_python() -> str:
    """Return 'python3' or 'python' depending on what's available.

    Caches the result so repeated calls don't fork subprocesses.
    """
    global _python_cache
    if _python_cache is not None:
        return _python_cache

    for candidate in ("python3", "python"):
        if shutil.which(candidate):
            _python_cache = candidate
            return candidate
    _python_cache = "python3"  # fallback, let it fail naturally
    return _python_cache


def detect_platform() -> str:
    """Return 'darwin', 'linux', or 'win32'."""
    return sys.platform


def is_windows() -> bool:
    return sys.platform == "win32"


# ── Known Issues ────────────────────────────────────────────────────

KNOWN_ISSUES: dict = {
    "ProductTrend": {
        "code": 401,
        "msg": "定制客户专用，暂不开放，如有需求请联系客服",
    },
}

# ── Endpoints that return gzip+base64 encoded data (not JSON objects)
ENCODED_ENDPOINTS: set = {
    "ProductTrendRequest",  # Temu/Walmart
    "ProductSalesVolume",
    "ProductRequestKeywordv2",
    "ShopRequest",  # Temu/Shopee
    "CategoryTree",  # Shopee/Walmart/Temu variants
}


# ── Core CLI Wrapper ────────────────────────────────────────────────

def run_sorftime_cmd(
    endpoint: str,
    params: str,
    domain: str,
    profile: Optional[str] = None,
    timeout: int = 60,
) -> tuple[int, str, str]:
    """Execute a sorftime CLI command. Returns (returncode, stdout, stderr).

    This is the SINGLE point where subprocess calls happen. All other
    call_api / call_api_paged functions route through here, so if the
    CLI output format changes, we only fix one place.
    """
    cli_path = os.environ.get("SF_CLI_PATH", "sorftime")

    # On Windows, resolve the full .CMD path so subprocess can exec it directly
    # (avoids shell=True which has a known thread-blocking bug in Python 3.14).
    if platform.system() == "Windows" and cli_path == "sorftime":
        exe = shutil.which("sorftime.cmd") or shutil.which("sorftime")
        if exe:
            cli_path = exe

    cmd = [cli_path, "api", endpoint, params, "--domain", str(domain)]
    if profile:
        cmd.extend(["--profile", profile])

    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            timeout=timeout,
        )
    except subprocess.TimeoutExpired:
        return -1, "", f"Command timed out after {timeout}s"
    except FileNotFoundError:
        return -1, "", f"'{cli_path}' not found. Install: npm install -g sorftime-cli"

    # On Windows, the CLI may output GBK instead of UTF-8 when the console
    # code page is 936/950. Try UTF-8 first, fall back to GBK.
    try:
        stdout = result.stdout.decode("utf-8")
    except UnicodeDecodeError:
        stdout = result.stdout.decode("gbk", errors="replace")
    try:
        stderr = result.stderr.decode("utf-8")
    except UnicodeDecodeError:
        stderr = result.stderr.decode("gbk", errors="replace")

    return result.returncode, stdout, stderr


def parse_json_output(raw: str) -> str:
    """Extract pure JSON from sorftime CLI stdout.

    The CLI may intersperse status lines ("- calling API...", "✓ success")
    and ANSI escape codes. This strips those and returns clean JSON text.
    """
    ansi_re = re.compile(r"\x1b\[[0-9;]*m")

    lines = raw.strip().splitlines()
    json_lines = []
    for line in lines:
        # Strip ANSI escape codes from the entire line first
        clean_line = ansi_re.sub("", line)
        stripped = clean_line.strip()
        if not stripped:
            continue
        # Status line: "- 正在调用API..." or "- calling API..."
        if stripped.startswith("-") and ("API" in stripped or "api" in stripped):
            continue
        # Success line: "✔ 调用成功" (may have had ANSI codes)
        if "调用成功" in stripped or "success" in stripped.lower():
            # Only skip if it's purely a status line (no JSON brackets)
            if "{" not in stripped and "[" not in stripped:
                continue
        # Append the cleaned line (without ANSI codes)
        json_lines.append(clean_line)

    joined = "\n".join(json_lines).strip()

    # Quick validation: if it parses as JSON, return as-is
    try:
        json.loads(joined)
        return joined
    except json.JSONDecodeError:
        pass

    # Fallback: find outermost { ... } or [ ... ]
    for bracket in ("{", "["):
        start = joined.find(bracket)
        end = joined.rfind("}" if bracket == "{" else "]")
        if start != -1 and end != -1 and end > start:
            candidate = joined[start : end + 1]
            try:
                json.loads(candidate)
                return candidate
            except json.JSONDecodeError:
                continue

    return joined


def check_response(data: dict, endpoint: str) -> bool:
    """Check the 'code' field in a parsed JSON response.

    Returns True for success (code=0 or code=11 'no data'), False otherwise.
    Prints warnings for known-issue endpoints.
    """
    code = data.get("Code") if "Code" in data else data.get("code")

    if code == 0 or code == 11 or code is None:
        return True

    msg = data.get("Message") or data.get("message") or "unknown error"
    print(f"[_sf_lib] {endpoint} returned error: Code={code}, Message={msg}", file=sys.stderr)

    if endpoint in KNOWN_ISSUES:
        issue = KNOWN_ISSUES[endpoint]
        print(f"[_sf_lib] ⚠️  {endpoint} known limitation: {issue['msg']}", file=sys.stderr)

    return False


# ── Retry & API Calling ────────────────────────────────────────────

def _is_retryable(returncode: int, data: Optional[dict]) -> bool:
    """Determine if a failed call should be retried."""
    # Network / subprocess errors
    if returncode != 0:
        return True
    if data is None:
        return True
    code = data.get("Code") if "Code" in data else data.get("code")
    # Code 99 = server-side processing error, worth retrying
    if code == 99:
        return True
    return False


def call_api(
    endpoint: str,
    domain: str,
    params_dict: dict,
    profile: Optional[str] = None,
    retries: int = 3,
    backoff_base: float = 1.5,
    max_backoff: float = 30.0,
    quiet: bool = False,
) -> dict:
    """Call a Sorftime API endpoint with automatic retry.

    Retry strategy:
    - 429 (rate limit): exponential backoff, base * (2 ** attempt)
    - 500 (server error): fast retry, 0.5s interval
    - 401/403 (auth): NO retry, fail immediately
    - Code 99 (processing error): up to 2 retries
    - Network/timeout: up to 2 retries

    Returns a dict. On success, the dict is the parsed API response.
    On failure after all retries, the dict contains:
        {"_sf_error": True, "_error": "...", "_endpoint": endpoint, "_attempts": N}
    """
    params_str = json.dumps(params_dict, ensure_ascii=False)
    last_error = None
    last_data = None

    for attempt in range(1, retries + 1):
        returncode, stdout, stderr = run_sorftime_cmd(
            endpoint, params_str, str(domain), profile
        )

        # HTTP-level errors from CLI output
        if returncode != 0:
            err_msg = stderr.strip() or f"exit code {returncode}"
            # 401/403 are not retryable
            if "401" in err_msg or "403" in err_msg:
                if not quiet:
                    print(f"[_sf_lib] {endpoint}: auth error (not retrying): {err_msg}", file=sys.stderr)
                return {
                    "_sf_error": True,
                    "_error": f"Auth error: {err_msg}",
                    "_endpoint": endpoint,
                    "_attempts": attempt,
                }
            # 429 (rate limit) — always retry with backoff
            if "429" in err_msg:
                wait = min(backoff_base * (2 ** (attempt - 1)), max_backoff)
                if not quiet:
                    print(f"[_sf_lib] {endpoint}: rate limited, retrying in {wait:.1f}s (attempt {attempt}/{retries})", file=sys.stderr)
                time.sleep(wait)
                last_error = err_msg
                continue
            # 500 — fast retry
            if "500" in err_msg:
                if not quiet:
                    print(f"[_sf_lib] {endpoint}: server error, retrying (attempt {attempt}/{retries})", file=sys.stderr)
                time.sleep(0.5)
                last_error = err_msg
                continue
            # Network / timeout — retry
            if attempt < retries:
                wait = min(backoff_base * (2 ** (attempt - 1)), max_backoff)
                if not quiet:
                    print(f"[_sf_lib] {endpoint}: {err_msg}, retrying in {wait:.1f}s (attempt {attempt}/{retries})", file=sys.stderr)
                time.sleep(wait)
                last_error = err_msg
                continue
            # Final attempt failed
            return {
                "_sf_error": True,
                "_error": f"CLI failed after {attempt} attempts: {err_msg}",
                "_endpoint": endpoint,
                "_attempts": attempt,
            }

        # Parse JSON
        json_str = parse_json_output(stdout)
        try:
            data = json.loads(json_str)
        except json.JSONDecodeError:
            if attempt < retries:
                if not quiet:
                    print(f"[_sf_lib] {endpoint}: JSON parse failed, retrying (attempt {attempt}/{retries})", file=sys.stderr)
                time.sleep(0.5)
                continue
            return {
                "_sf_error": True,
                "_error": f"JSON parse failed after {attempt} attempts",
                "_endpoint": endpoint,
                "_attempts": attempt,
                "_raw": stdout[:500],
            }

        # Handle string responses (gzip+base64 encoded data)
        if isinstance(data, str):
            if endpoint in ENCODED_ENDPOINTS:
                return {"_sf_encoded": True, "_data": data, "_endpoint": endpoint}
            if not quiet:
                print(f"[_sf_lib] {endpoint}: response is a string (may need sf-decode.py)", file=sys.stderr)
            return data if isinstance(data, dict) else {"_sf_raw_string": data}

        # Check business error code
        code = data.get("Code") if "Code" in data else data.get("code")

        # Code=11 means "no data" — not an error, just empty
        if code == 11:
            return data

        if code == 99 and attempt < min(retries, 3):
            if not quiet:
                print(f"[_sf_lib] {endpoint}: server processing error (code=99), retrying (attempt {attempt}/{retries})", file=sys.stderr)
            time.sleep(1.0)
            last_data = data
            continue

        if code and code != 0:
            msg = data.get("Message") or data.get("message") or ""
            # Code=4 (params error) — not retryable
            if code == 4:
                return {
                    "_sf_error": True,
                    "_error": f"Parameter error (Code=4): {msg}",
                    "_endpoint": endpoint,
                    "_code": 4,
                }
            # Code=97 (quota exhausted) — not retryable
            if code == 97:
                return {
                    "_sf_error": True,
                    "_error": f"Quota exhausted (Code=97): {msg}",
                    "_endpoint": endpoint,
                    "_code": 97,
                }
            # Code=98 (unauthorized endpoint) — not retryable
            if code == 98:
                return {
                    "_sf_error": True,
                    "_error": f"Endpoint not authorized (Code=98): {msg}",
                    "_endpoint": endpoint,
                    "_code": 98,
                }
            # Other non-zero codes — retry if retryable
            if _is_retryable(0, data) and attempt < retries:
                if not quiet:
                    print(f"[_sf_lib] {endpoint}: Code={code}, retrying (attempt {attempt}/{retries})", file=sys.stderr)
                time.sleep(0.5)
                last_data = data
                continue
            return {
                "_sf_error": True,
                "_error": f"Code={code}: {msg}",
                "_endpoint": endpoint,
                "_code": code,
                "_attempts": attempt,
            }

        # Success (code=0)
        return data

    # Exhausted all retries
    return {
        "_sf_error": True,
        "_error": f"Failed after {retries} attempts. Last error: {last_error}",
        "_endpoint": endpoint,
        "_attempts": retries,
        "_last_response": last_data,
    }


def call_api_paged(
    endpoint: str,
    domain: str,
    params_dict: dict,
    profile: Optional[str] = None,
    delay: float = 0.2,
    max_pages: int = 50,
    quiet: bool = False,
) -> dict:
    """Call a paginated API endpoint, merging all pages into one response.

    Supports both pageIndex-based and pageToken-based pagination.
    Returns merged response with _sf_batch_pages and _sf_batch_total_items metadata.
    """
    all_items = []
    merged_data = None
    page = params_dict.get("pageIndex") or params_dict.get("page") or 1
    page_size = params_dict.get("pageSize") or 20
    page_token = params_dict.get("pageToken")

    for _ in range(max_pages):
        current_params = {**params_dict}
        if page_token is not None:
            current_params["pageToken"] = page_token
            current_params["pageSize"] = page_size
        else:
            current_params["pageIndex"] = page
            current_params["pageSize"] = page_size

        result = call_api(endpoint, domain, current_params, profile, quiet=quiet)
        if result.get("_sf_error"):
            return result

        data = result.get("Data") or result.get("data")
        if data is None:
            break

        if isinstance(data, dict):
            # Find list key
            list_key = None
            for key in ("Products", "List", "Items", "Records", "Data", "records"):
                if key in data and isinstance(data[key], list):
                    list_key = key
                    break

            if list_key:
                items = data[list_key]
                if not items:
                    break
                all_items.extend(items)
                merged_data = dict(data)
                merged_data[list_key] = all_items
                # Check for pageToken
                new_token = data.get("nextPageToken") or data.get("NextPageToken")
                if new_token and new_token != page_token:
                    page_token = new_token
                else:
                    break
            else:
                merged_data = data
                break
        elif isinstance(data, list):
            if not data:
                break
            all_items.extend(data)
            merged_data = all_items
            break
        else:
            merged_data = data
            break

        page += 1
        time.sleep(delay)

    return {
        "code": 0,
        "msg": "success (auto-paged)",
        "data": merged_data,
        "Data": merged_data,
        "_sf_batch_pages": page - 1 if page_token is None else "token-based",
        "_sf_batch_total_items": len(all_items) if isinstance(all_items, list) else None,
    }


# ── Field Extraction ───────────────────────────────────────────────

def _get_list_data(data: dict) -> list:
    """Extract list data from common response structures."""
    d = data.get("Data") or data.get("data") or {}
    if isinstance(d, dict) and "Products" in d:
        return d["Products"]
    if isinstance(d, list):
        return d
    return []


def extract_asins(data: dict, top: int = None) -> list:
    """Extract ASIN list from CategoryRequest / ProductQuery results."""
    items = _get_list_data(data)
    asins = []
    for item in items:
        if isinstance(item, dict):
            asin = item.get("Asin") or item.get("asin") or item.get("ASIN")
            if asin:
                asins.append(asin)
    if top is not None:
        if top <= 0:
            return []
        asins = asins[:top]
    return asins


def extract_summary(data: dict) -> dict:
    """Extract core product metrics from ProductRequest result.

    Returns BOTH normalized field names AND _raw original fields so
    agents can use either convention.
    """
    d = data.get("Data") or data.get("data")
    if isinstance(d, list) and len(d) > 0:
        d = d[0]
    if not isinstance(d, dict):
        return {}

    monthly_sales = None
    month_trend = d.get("ListingSalesVolumeOfMonthTrend")
    if isinstance(month_trend, list) and len(month_trend) >= 2:
        monthly_sales = month_trend[-1]
    if monthly_sales is None:
        monthly_sales = d.get("ListingSalesVolumeOfMonth")

    return {
        "asin": d.get("Asin") or d.get("asin") or d.get("ASIN"),
        "title": d.get("Title") or d.get("title"),
        "price": d.get("SalesPrice") or d.get("Price") or d.get("price"),
        "monthlySales": monthly_sales,
        "ratings": d.get("Ratings") or d.get("ratings"),
        "brand": d.get("Brand") or d.get("brand"),
        "seller": d.get("BuyboxSeller") or d.get("seller"),
        "category": d.get("Category") or d.get("BsrCategory") or d.get("category"),
        "nodeId": d.get("NodeId") or d.get("nodeId"),
        "fba": d.get("IsFBA") or d.get("isFBA"),
        "_raw": {
            k: v for k, v in d.items()
            if k.lower() in (
                "asin", "title", "salesprice", "price",
                "listingsalesvolumeofmonth", "listingsalesvolumeofmonthtrend",
                "ratings", "brand", "buyboxseller", "category", "bsrcategory",
                "nodeid", "isfba",
            )
        },
    }


def extract_keywords(data: dict, top: int = 10) -> list:
    """Extract top N keywords from ASINRequestKeywordv2 / KeywordSearchResults.

    Handles both nested object structure (ASINRequestKeywordv2) and flat structure.
    """
    items = data.get("Data") or data.get("data") or []
    if not isinstance(items, list):
        return []

    result = []
    for item in items[:top]:
        if not isinstance(item, dict):
            continue

        keyword_obj = item.get("Keyword")
        if isinstance(keyword_obj, dict):
            result.append({
                "keyword": keyword_obj.get("Keyword") or keyword_obj.get("keyword"),
                "searchVolume": keyword_obj.get("SearchVolume") or keyword_obj.get("searchVolume"),
                "share": item.get("ShowShare") or item.get("showShare"),
            })
        else:
            result.append({
                "keyword": item.get("keyword") or item.get("Keyword"),
                "searchVolume": item.get("searchVolume") or item.get("SearchVolume"),
                "share": item.get("ShowShare") or item.get("showShare") or item.get("show_share"),
            })
    return result


def extract_temu_products(data: dict) -> list[dict]:
    """Extract Temu product summaries from ProductRequest/ProductSearch results.

    Returns a list of normalized dicts with common field names.
    """
    d = data.get("Data") or data.get("data")
    if isinstance(d, dict):
        # Single product (ProductRequest)
        d = [d]
    if not isinstance(d, list):
        return []

    result = []
    for item in d:
        if not isinstance(item, dict):
            continue
        result.append({
            "productId": item.get("ProductId"),
            "productName": item.get("ProductName"),
            "storeName": item.get("StoreName"),
            "brandName": item.get("BrandName"),
            "cumulativeSaleCount": item.get("CumulativeSaleCount"),
            "monthlySaleCount": item.get("MonthlySaleCount"),
            "monthlySaleAmount": item.get("MonthlySaleAmount"),
            "monthlySaleCountGrowth": item.get("MonthlySaleCountGrowth"),
            "price": item.get("Price"),
            "managedType": item.get("ManagedType"),
            "reviewCount": item.get("ReviewCount"),
            "star": item.get("Star"),
            "saleTime": item.get("SaleTime"),
            "_raw": item,
        })
    return result


def extract_sales_trend(data: dict) -> list:
    """Extract time series from AsinSalesVolume: [[date, sales, type], ...]"""
    items = data.get("Data") or data.get("data") or []
    if not isinstance(items, list):
        return []
    return items


def extract_field_path(data: dict, path: str) -> any:
    """Safely extract a field by dot-notation path.

    Example: extract_field_path(data, "Data.Products[0].Asin")
    Returns None if any segment is missing (never raises).
    """
    segments = re.split(r"\.|(?=\[)", path)
    current = data
    for seg in segments:
        if seg.startswith("[") and seg.endswith("]"):
            idx = int(seg[1:-1])
            if isinstance(current, list) and 0 <= idx < len(current):
                current = current[idx]
            else:
                return None
        elif isinstance(current, dict):
            current = current.get(seg)
            if current is None:
                # Try PascalCase variant
                pascal = seg[0].upper() + seg[1:] if seg else seg
                current = data.get(pascal) if isinstance(data, dict) else None
                if current is None:
                    return None
        else:
            return None
    return current


# ── Response Size Estimation ───────────────────────────────────────

ESTIMATED_SIZES: dict = {
    "CategoryTree":      {"est_bytes": "10K-1M",   "est_tokens": "2K-250K"},
    "CategoryRequest":   {"est_bytes": "50K-500K", "est_tokens": "12K-125K"},
    "ProductRequest":    {"est_bytes": "5K-50K",   "est_tokens": "1K-12K"},
    "ProductQuery":      {"est_bytes": "50K-1M",   "est_tokens": "12K-250K"},
    "AsinSalesVolume":   {"est_bytes": "2K-5K",    "est_tokens": "500-1K"},
    "KeywordRequest":    {"est_bytes": "3K-10K",   "est_tokens": "750-2K"},
    "CategoryTrend":     {"est_bytes": "1K-3K",    "est_tokens": "250-750"},
    "KeywordSearchResults":  {"est_bytes": "10K-100K", "est_tokens": "2K-25K"},
    "KeywordQuery":      {"est_bytes": "5K-20K",   "est_tokens": "1K-5K"},
    "ASINRequestKeywordv2": {"est_bytes": "10K-100K", "est_tokens": "2K-25K"},
    "ProductReviewsCollection": {"est_bytes": "2K-5K", "est_tokens": "500-1K"},
    "ProductReviewsQuery":      {"est_bytes": "5K-50K", "est_tokens": "1K-12K"},
    "KeywordExtends":    {"est_bytes": "5K-50K",   "est_tokens": "1K-12K"},
    "ProductVariationHistory": {"est_bytes": "1K-5K", "est_tokens": "250-1K"},

    # Temu endpoints
    "CategoryTree":        {"est_bytes": "10M+",      "est_tokens": "2.5M+"},
    "CategoryRequest":     {"est_bytes": "50K-500K",  "est_tokens": "12K-125K"},
    "CategorySearch":      {"est_bytes": "50K-500K",  "est_tokens": "12K-125K"},
    "CategorySearchFromName": {"est_bytes": "1K-5K",  "est_tokens": "250-1K"},
    "ProductRequest":      {"est_bytes": "5K-50K",    "est_tokens": "1K-12K"},
    "ProductSearch":       {"est_bytes": "50K-500K",  "est_tokens": "12K-125K"},
    "ProductSearchFromName": {"est_bytes": "50K-500K","est_tokens": "12K-125K"},
    "ProductTrendRequest": {"est_bytes": "10K-50K",   "est_tokens": "2K-12K"},
    "ShopRequest":         {"est_bytes": "5K-20K",    "est_tokens": "1K-5K"},
}


def estimate_size(endpoint: str) -> dict:
    """Return estimated response size for an endpoint.

    Returns {"est_bytes": "...", "est_tokens": "..."} or defaults for unknown endpoints.
    """
    return ESTIMATED_SIZES.get(
        endpoint,
        {"est_bytes": "unknown", "est_tokens": "unknown"},
    )


# ── Critical Fields ────────────────────────────────────────────────

CRITICAL_FIELDS: dict = {
    "ProductRequest": [
        "Asin", "Title", "SalesPrice", "ListingSalesVolumeOfMonth",
        "ListingSalesVolumeOfMonthTrend", "Ratings", "Star", "Brand",
        "BuyboxSeller", "IsFBA", "BsrCategory", "NodeId",
    ],
    "CategoryRequest": [
        "asinList", "ProductCount", "AvgPrice", "Products",
    ],
    "KeywordRequest": [
        "Keyword", "SearchVolume", "competition", "trend",
    ],
    "AsinSalesVolume": [
        "date", "sales", "type",
    ],
    "ASINRequestKeywordv2": [
        "Keyword", "SearchVolume", "ShowShare",
    ],
    "ProductQuery": [
        "Asin", "Title", "SalesPrice", "ListingSalesVolumeOfMonth",
        "Ratings", "IsFBA",
    ],
    "CategoryTrend": [
        "trendIndex", "data",
    ],
    "ProductReviewsQuery": [
        "reviewTitle", "reviewContent", "star", "date",
    ],
    "KeywordBatchSubscription": [
        "taskId",
    ],
    "KeywordBatchScheduleList": [
        "scheduleList",
    ],

    # Temu fields
    "CategoryTree": [
        "Id", "ParentId", "NodeId", "Name", "CNName", "URL",
    ],
    "CategoryRequest": [
        "IsSubCategory", "Products",
    ],
    "CategorySearch": [
        "Name", "NodeId", "MonthlySaleCount", "MonthlySaleAmount",
        "AvgPrice", "AvgReviewCount", "AvgStar", "SellerCount",
    ],
    "ProductRequest": [
        "ProductId", "ProductName", "Photo", "StoreName", "BrandName",
        "CumulativeSaleCount", "MonthlySaleCount", "MonthlySaleAmount",
        "Price", "ManagedType", "ReviewCount", "Star", "SaleTime",
    ],
    "ProductSearch": [
        "ProductId", "ProductName", "MonthlySaleCount", "Price",
        "ReviewCount", "Star", "ManagedType",
    ],
    "ProductTrendRequest": [
        "ProductId", "SaleCountTrend", "CumulativeSaleCountTrend",
        "SaleAmountTrend", "AvgPriceTrend", "ReviewCountTrend", "StarTrend",
    ],
    "ShopRequest": [
        "ShopId", "ShopName", "ShopType", "ShopStar", "ShopFansCount",
        "ProductCount", "SaleCount", "SaleAmount", "ManagedType",
    ],
}


def get_critical_fields(endpoint: str) -> list:
    """Return the list of critical field names for an endpoint.

    Agents should extract only these fields to save tokens when reading
    large responses.
    """
    return CRITICAL_FIELDS.get(endpoint, [])


# ── Field Alias Map ────────────────────────────────────────────────

# Maps common English keywords → (actual_field_name, endpoint_pattern)
# endpoint_pattern can be a specific endpoint name or "*" for all.
FIELD_ALIASES: dict = {
    # Product fields
    "asin":         ("Asin", "ProductRequest"),
    "title":        ("Title", "ProductRequest"),
    "price":        ("SalesPrice", "ProductRequest"),
    "monthly sales": ("ListingSalesVolumeOfMonth", "ProductRequest"),
    "月销量":        ("ListingSalesVolumeOfMonth", "ProductRequest"),
    "sales":        ("ListingSalesVolumeOfMonth", "ProductRequest"),
    "ratings":      ("Ratings", "ProductRequest"),
    "reviews":      ("Ratings", "ProductRequest"),
    "评论":          ("Ratings", "ProductRequest"),
    "brand":        ("Brand", "ProductRequest"),
    "品牌":          ("Brand", "ProductRequest"),
    "seller":       ("BuyboxSeller", "ProductRequest"),
    "卖家":          ("BuyboxSeller", "ProductRequest"),
    "fba":          ("IsFBA", "ProductRequest"),
    "category":     ("BsrCategory", "ProductRequest"),
    "类目":          ("BsrCategory", "ProductRequest"),
    "node id":      ("NodeId", "CategoryRequest"),
    "trend":        ("ListingSalesVolumeOfMonthTrend", "ProductRequest"),
    "销量趋势":       ("ListingSalesVolumeOfMonthTrend", "ProductRequest"),

    # Keyword fields
    "search volume": ("SearchVolume", "KeywordRequest"),
    "搜索量":         ("SearchVolume", "KeywordRequest"),
    "keyword":       ("Keyword", "KeywordRequest"),
    "share":         ("ShowShare", "ASINRequestKeywordv2"),
    "份额":           ("ShowShare", "ASINRequestKeywordv2"),
    "competition":   ("competition", "KeywordRequest"),
    "竞争度":         ("competition", "KeywordRequest"),

    # Category fields
    "product count": ("ProductCount", "CategoryRequest"),
    "avg price":     ("AvgPrice", "CategoryRequest"),
    "均价":           ("AvgPrice", "CategoryRequest"),
    "top asins":     ("asinList", "CategoryRequest"),

    # Monitoring fields
    "task id":       ("taskId", "KeywordBatchSubscription"),
    "schedule":      ("scheduleList", "KeywordBatchScheduleList"),

    # Additional aliases for common lookups
    "star":          ("Star", "ProductRequest"),
    "stars":         ("Star", "ProductRequest"),
    "星级":           ("Star", "ProductRequest"),
    "date":          ("date", "AsinSalesVolume"),
    "日期":           ("date", "AsinSalesVolume"),
    "review title":  ("reviewTitle", "ProductReviewsQuery"),
    "review content": ("reviewContent", "ProductReviewsQuery"),
    "评论内容":        ("reviewContent", "ProductReviewsQuery"),
    "评论标题":        ("reviewTitle", "ProductReviewsQuery"),
    "products":      ("Products", "CategoryRequest"),
    "产品列表":        ("Products", "CategoryRequest"),
    "data":          ("data", "CategoryTrend"),
    "trend index":   ("trendIndex", "CategoryTrend"),
    "趋势指标":        ("trendIndex", "CategoryTrend"),

    # Temu fields (domain 701/705)
    "product id":     ("ProductId", "ProductRequest"),
    "产品id":          ("ProductId", "ProductRequest"),
    "product name":    ("ProductName", "ProductRequest"),
    "产品名称":         ("ProductName", "ProductRequest"),
    "store name":      ("StoreName", "ProductRequest"),
    "店铺名称":         ("StoreName", "ProductRequest"),
    "brand name":      ("BrandName", "ProductRequest"),
    "品牌名称":         ("BrandName", "ProductRequest"),
    "cumulative sales": ("CumulativeSaleCount", "ProductRequest"),
    "累计销量":         ("CumulativeSaleCount", "ProductRequest"),
    "monthly sales temu": ("MonthlySaleCount", "ProductRequest"),
    "月销售额":         ("MonthlySaleAmount", "ProductRequest"),
    "managed type":    ("ManagedType", "ProductRequest"),
    "托管类型":         ("ManagedType", "ProductRequest"),
    "review count":    ("ReviewCount", "ProductRequest"),
    "评论数":           ("ReviewCount", "ProductRequest"),
    "sale time":       ("SaleTime", "ProductRequest"),
    "上架时间":         ("SaleTime", "ProductRequest"),
    "shop id":         ("ShopId", "ShopRequest"),
    "店铺id":          ("ShopId", "ShopRequest"),
    "shop name":       ("ShopName", "ShopRequest"),
    "shop type":       ("ShopType", "ShopRequest"),
    "店铺类型":         ("ShopType", "ShopRequest"),
    "shop fans":       ("ShopFansCount", "ShopRequest"),
    "粉丝数":           ("ShopFansCount", "ShopRequest"),
    "semi managed":    ("SemiManagedShopCount", "CategorySearch"),
    "半托管":           ("SemiManagedShopCount", "CategorySearch"),
    "star seller":     ("StarSellerCount", "CategorySearch"),
    "明星卖家":         ("StarSellerCount", "CategorySearch"),
    "new product":     ("NewProductCount", "CategorySearch"),
    "新品数量":         ("NewProductCount", "CategorySearch"),
    "node id temu":    ("NodeId", "CategoryRequest"),
}


def search_field(query: str, endpoint: Optional[str] = None) -> list[dict]:
    """Fuzzy-search field aliases by keyword.

    Returns a list of matching {keyword, field, endpoint, score} dicts.
    Score is a simple substring match score (higher = better).
    """
    query_lower = query.lower().strip()
    results = []

    for alias_keyword, (field_name, ep_pattern) in FIELD_ALIASES.items():
        # Match query against alias keyword
        score = 0
        if query_lower == alias_keyword.lower():
            score = 100
        elif query_lower in alias_keyword.lower():
            score = 70
        elif alias_keyword.lower() in query_lower:
            score = 60
        # Also fuzzy-match: check word overlap
        else:
            q_words = set(query_lower.split())
            a_words = set(alias_keyword.lower().split())
            overlap = q_words & a_words
            if overlap:
                score = 30 + len(overlap) * 10

        if score == 0:
            # Try matching against field name directly
            if query_lower in field_name.lower():
                score = 20

        if score > 0:
            # Filter by endpoint if specified
            if endpoint and ep_pattern != "*" and endpoint != ep_pattern:
                continue
            results.append({
                "keyword": alias_keyword,
                "field": field_name,
                "endpoint": ep_pattern,
                "score": score,
            })

    results.sort(key=lambda x: x["score"], reverse=True)
    return results


# ── Field Discovery (for sf-field-find.py) ─────────────────────────

def discover_fields(data: dict, prefix: str = "", max_depth: int = 4, _depth: int = 0) -> list[str]:
    """Recursively discover all field paths in a JSON response.

    Returns a flat list of dot-notation paths like "Data[0].Asin".
    """
    if _depth > max_depth:
        return [f"{prefix}..."]
    paths = []
    if isinstance(data, dict):
        for key, value in data.items():
            current = f"{prefix}.{key}" if prefix else key
            paths.append(current)
            if isinstance(value, (dict, list)) and _depth < max_depth:
                paths.extend(discover_fields(value, current, max_depth, _depth + 1))
    elif isinstance(data, list) and len(data) > 0:
        paths.extend(discover_fields(data[0], f"{prefix}[0]", max_depth, _depth))
    return paths


# ── Utility ──────────────────────────────────────────────────────

def safe_filename(name: str) -> str:
    """Convert a string to a filesystem-safe filename component."""
    return name.replace("/", "_").replace("\\", "_").replace(":", "_")
