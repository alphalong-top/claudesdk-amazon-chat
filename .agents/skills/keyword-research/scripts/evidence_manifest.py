#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate evidence.json for keyword-research reports."""
import json
from pathlib import Path
from typing import Any, Dict, List


def _has_value(value: Any) -> bool:
    if value is None or value == "":
        return False
    if isinstance(value, (list, dict)) and not value:
        return False
    return True


def _number(value: Any) -> float:
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def _claim(claim_id: str, text: str, kind: str, source: str, json_path: str, quote: str = "") -> Dict[str, Any]:
    return {
        "id": claim_id,
        "text": text,
        "kind": kind,
        "sourceFilePath": source,
        "jsonPath": json_path,
        "rowSelector": {},
        "quote": quote,
    }


def _total_categorized(categorized: Dict[str, Any]) -> int:
    total = 0
    for keywords in categorized.values():
        if isinstance(keywords, list):
            total += len(keywords)
    return total


def build_evidence_manifest(
    asin: str,
    site: str,
    keywords: List[Dict[str, Any]],
    categorized: Dict[str, Any],
    product_info: Dict[str, Any] | None = None,
) -> Dict[str, List[Dict[str, Any]]]:
    claims: List[Dict[str, Any]] = []
    product_info = product_info or {}

    if _has_value(keywords):
        claims.append(_claim(
            "keyword-raw-count",
            f"Sorftime 返回 {len(keywords)} 个原始关键词",
            "source_data",
            "keywords_raw.json",
            "$",
            f"count: {len(keywords)}",
        ))

        total_search_volume = int(sum(_number(item.get("search_volume")) for item in keywords if isinstance(item, dict)))
        claims.append(_claim(
            "keyword-total-search-volume",
            f"关键词词库总搜索量为 {total_search_volume}",
            "computed_metric",
            "keywords_raw.json",
            "$[*].search_volume",
            f"total_search_volume: {total_search_volume}",
        ))

        cpcs = [_number(item.get("cpc")) for item in keywords if isinstance(item, dict)]
        if cpcs:
            avg_cpc = round(sum(cpcs) / len(cpcs), 2)
            claims.append(_claim(
                "keyword-average-cpc",
                f"关键词平均 CPC 为 ${avg_cpc}",
                "computed_metric",
                "keywords_raw.json",
                "$[*].cpc",
                f"avg_cpc: {avg_cpc}",
            ))

    total_categorized = _total_categorized(categorized)
    if total_categorized:
        claims.append(_claim(
            "keyword-classification",
            f"关键词已按 8 维模型分类，共 {total_categorized} 个分类结果",
            "agent_judgment",
            "categorized_result.json",
            "$",
            f"total_categorized: {total_categorized}",
        ))

        negative_count = len(categorized.get("NEGATIVE") or [])
        claims.append(_claim(
            "keyword-negative-strategy",
            f"否定词策略基于 {negative_count} 个 NEGATIVE 分类词生成",
            "agent_judgment",
            "categorized_result.json",
            "$.NEGATIVE",
            f"negative_count: {negative_count}",
        ))

        claims.append(_claim(
            "keyword-ad-strategy",
            "广告投放策略由 CORE、MATERIAL、SCENARIO、ATTRIBUTE、FUNCTION 等分类结果推导",
            "agent_judgment",
            "categorized_result.json",
            "$",
        ))

    if _has_value(product_info):
        claims.append(_claim(
            "keyword-product-context",
            f"关键词分类使用 ASIN {asin} ({site}) 的产品上下文",
            "source_data",
            "product_info.json",
            "$",
            str(product_info.get("product_name") or product_info.get("title") or ""),
        ))

    return {"claims": claims}


def write_evidence_manifest(
    output_dir: str | Path,
    asin: str,
    site: str,
    keywords: List[Dict[str, Any]],
    categorized: Dict[str, Any],
    product_info: Dict[str, Any] | None = None,
) -> bool:
    manifest = build_evidence_manifest(asin, site, keywords, categorized, product_info)
    if not manifest["claims"]:
        return False

    output_path = Path(output_dir) / "evidence.json"
    output_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return True
