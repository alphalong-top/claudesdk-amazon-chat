#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate evidence.json for review-analysis reports."""
import argparse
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


def _first_pain_point(analysis: Dict[str, Any]) -> Dict[str, Any]:
    pain_points = analysis.get("pain_points") or analysis.get("painPoints") or []
    if isinstance(pain_points, dict):
        for value in pain_points.values():
            if isinstance(value, list) and value:
                return value[0] if isinstance(value[0], dict) else {"category": str(value[0])}
            if isinstance(value, dict):
                return value
    if isinstance(pain_points, list) and pain_points:
        return pain_points[0] if isinstance(pain_points[0], dict) else {"category": str(pain_points[0])}
    return {}


def build_evidence_manifest(analysis: Dict[str, Any]) -> Dict[str, List[Dict[str, Any]]]:
    claims: List[Dict[str, Any]] = []
    product = analysis.get("product") or analysis.get("product_info") or {}
    summary = analysis.get("summary") or {}
    source = "data/negative_reviews_analysis.json"

    rating = product.get("rating") or product.get("评分")
    if _has_value(rating):
        claims.append(_claim(
            "review-product-rating",
            f"产品评分为 {rating}",
            "source_data",
            source,
            "$.product.rating",
            f"rating: {rating}",
        ))

    negative_count = summary.get("negative_review_count") or summary.get("negativeReviews") or summary.get("差评数量")
    if _has_value(negative_count):
        claims.append(_claim(
            "review-negative-sample-size",
            f"差评分析样本为 {negative_count} 条",
            "computed_metric",
            source,
            "$.summary.negative_review_count",
            f"negative_review_count: {negative_count}",
        ))

    total_reviews = summary.get("total_reviews") or summary.get("totalReviews") or summary.get("评论总数")
    if _has_value(total_reviews):
        claims.append(_claim(
            "review-total-sample-size",
            f"评论总样本为 {total_reviews} 条",
            "computed_metric",
            source,
            "$.summary.total_reviews",
            f"total_reviews: {total_reviews}",
        ))

    pain_point = _first_pain_point(analysis)
    if _has_value(pain_point):
        category = pain_point.get("category") or pain_point.get("name") or pain_point.get("类别") or "核心痛点"
        count = pain_point.get("count") or pain_point.get("数量")
        text = f"核心痛点包含 {category}"
        if _has_value(count):
            text += f"，涉及 {count} 条评论"
        quote = ""
        quotes = pain_point.get("quotes") or pain_point.get("customer_quotes") or pain_point.get("客户引用") or []
        if isinstance(quotes, list) and quotes:
            quote = str(quotes[0])
        claims.append(_claim(
            "review-pain-point-summary",
            text,
            "agent_judgment",
            source,
            "$.pain_points[0]",
            quote,
        ))

        if _has_value(pain_point.get("recommendations") or pain_point.get("改进建议")):
            claims.append(_claim(
                "review-improvement-recommendations",
                "产品改进建议来自差评痛点根源分析",
                "agent_judgment",
                source,
                "$.pain_points[0].recommendations",
            ))

    return {"claims": claims}


def write_evidence_manifest(output_dir: str | Path) -> bool:
    output_path = Path(output_dir)
    analysis_path = output_path / "data" / "negative_reviews_analysis.json"
    if not analysis_path.exists():
        return False

    analysis = json.loads(analysis_path.read_text(encoding="utf-8"))
    manifest = build_evidence_manifest(analysis)
    if not manifest["claims"]:
        return False

    (output_path / "evidence.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate review-analysis evidence.json")
    parser.add_argument("output_dir", help="review-analysis report directory")
    args = parser.parse_args()
    if write_evidence_manifest(args.output_dir):
        print("evidence.json generated")
        return 0
    print("evidence.json not generated: missing analysis data or claims")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
