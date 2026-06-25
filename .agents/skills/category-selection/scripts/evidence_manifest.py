#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate evidence.json for category-selection reports."""
import json
from pathlib import Path
from typing import Any, Dict, List


def _has_value(value: Any) -> bool:
    if value is None or value == "":
        return False
    if isinstance(value, (list, dict)) and not value:
        return False
    return True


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


def build_evidence_manifest(data: Dict[str, Any], scores: Dict[str, Any], total_score: Any) -> Dict[str, List[Dict[str, Any]]]:
    claims: List[Dict[str, Any]] = []
    products = data.get("Top100产品") or []
    stats = data.get("类目统计报告") or data.get("统计数据") or {}

    if _has_value(products):
        claims.append(_claim(
            "category-top100-products",
            f"Sorftime 返回 Top100 产品 {len(products)} 条",
            "source_data",
            "data.json",
            "$.Top100产品",
            f"count: {len(products)}",
        ))

    if isinstance(stats, dict):
        revenue = stats.get("top100产品月销额", stats.get("类目月销额"))
        if _has_value(revenue):
            claims.append(_claim(
                "category-monthly-revenue",
                f"类目月销额为 {revenue}",
                "source_data",
                "data.json",
                "$.类目统计报告.top100产品月销额",
                f"top100产品月销额: {revenue}",
            ))

    if _has_value(total_score):
        claims.append(_claim(
            "category-total-score",
            f"五维评分总分为 {total_score}/100",
            "computed_metric",
            "scores.json",
            "$.total_score",
            f"total_score: {total_score}",
        ))

    if _has_value(scores):
        claims.append(_claim(
            "category-score-dimensions",
            "五维评分由市场规模、增长潜力、竞争烈度、进入壁垒、利润空间组成",
            "computed_metric",
            "scores.json",
            "$.scores",
        ))
        if "进入壁垒" in scores:
            claims.append(_claim(
                "category-entry-barrier",
                f"进入壁垒评分为 {scores.get('进入壁垒')}/20",
                "agent_judgment",
                "scores.json",
                "$.scores.进入壁垒",
                f"进入壁垒: {scores.get('进入壁垒')}",
            ))

    return {"claims": claims}


def write_evidence_manifest(output_dir: str | Path, data: Dict[str, Any], scores: Dict[str, Any], total_score: Any) -> bool:
    output_path = Path(output_dir) / "evidence.json"
    manifest = build_evidence_manifest(data, scores, total_score)
    if not manifest["claims"]:
        return False
    output_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return True
