#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate evidence.json for product-research reports from data.json."""
import json
from pathlib import Path
from typing import Any, Dict, List


def _has_value(value: Any) -> bool:
    if value is None:
        return False
    if value == "":
        return False
    if isinstance(value, (list, dict)) and not value:
        return False
    return True


def _claim(claim_id: str, text: str, kind: str, json_path: str, quote: str = "") -> Dict[str, Any]:
    return {
        "id": claim_id,
        "text": text,
        "kind": kind,
        "sourceFilePath": "data.json",
        "jsonPath": json_path,
        "rowSelector": {},
        "quote": quote,
    }


def build_evidence_manifest(data: Dict[str, Any]) -> Dict[str, List[Dict[str, Any]]]:
    claims: List[Dict[str, Any]] = []

    overview = data.get("market_overview") or {}
    if isinstance(overview, dict):
        if _has_value(overview.get("top100_monthly_sales")):
            claims.append(_claim(
                "market-top100-sales",
                f"Top100 月销量为 {overview.get('top100_monthly_sales')}",
                "source_data",
                "$.market_overview.top100_monthly_sales",
                f"top100_monthly_sales: {overview.get('top100_monthly_sales')}",
            ))
        if _has_value(overview.get("avg_price")):
            claims.append(_claim(
                "market-average-price",
                f"均价为 {overview.get('avg_price')}",
                "computed_metric",
                "$.market_overview.avg_price",
                f"avg_price: {overview.get('avg_price')}",
            ))

    decision = data.get("decision") or data.get("go_nogo") or {}
    if isinstance(decision, dict):
        score = decision.get("overall_score", decision.get("total_score"))
        verdict = decision.get("verdict", decision.get("recommendation", ""))
        if _has_value(score):
            claims.append(_claim(
                "decision-overall-score",
                f"选品决策评分为 {score}{f'，结论：{verdict}' if verdict else ''}",
                "agent_judgment",
                "$.decision.overall_score",
                f"overall_score: {score}",
            ))
        dimensions = decision.get("dimensions") or decision.get("scores")
        if _has_value(dimensions):
            claims.append(_claim(
                "decision-score-dimensions",
                "选品决策评分由五维评分明细支撑",
                "agent_judgment",
                "$.decision.dimensions",
            ))

    voc = data.get("voc_analysis") or {}
    if isinstance(voc, dict) and _has_value(voc.get("dimensions")):
        claims.append(_claim(
            "voc-dimensions",
            "VOC 总结来自差评维度归类",
            "agent_judgment",
            "$.voc_analysis.dimensions",
        ))

    barriers = data.get("barriers")
    if _has_value(barriers):
        claims.append(_claim(
            "entry-barriers",
            "进入壁垒评估来自结构化壁垒清单",
            "agent_judgment",
            "$.barriers",
        ))

    cross = data.get("cross_analysis") or {}
    if isinstance(cross, dict) and _has_value(cross.get("price_type_matrix")):
        claims.append(_claim(
            "cross-price-type-matrix",
            "价格与产品类型交叉分析来自脚本统计矩阵",
            "computed_metric",
            "$.cross_analysis.price_type_matrix",
        ))

    return {"claims": claims}


def write_evidence_manifest(output_dir: str | Path, data: Dict[str, Any], overwrite: bool = False) -> bool:
    output_path = Path(output_dir) / "evidence.json"
    if output_path.exists() and not overwrite:
        return False

    manifest = build_evidence_manifest(data)
    if not manifest["claims"]:
        return False

    output_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return True
