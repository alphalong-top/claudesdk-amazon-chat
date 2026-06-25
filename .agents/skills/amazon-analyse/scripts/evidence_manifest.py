#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate evidence.json for amazon-analyse reports."""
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


def _as_list(value: Any) -> List[Any]:
    if isinstance(value, list):
        return value
    if isinstance(value, dict):
        for key in ("items", "data", "rows", "keywords", "reviews"):
            if isinstance(value.get(key), list):
                return value[key]
    return []


def _load_json_if_exists(path: Path) -> Any:
    if not path.exists():
        return None
    return json.loads(path.read_text(encoding="utf-8"))


def build_evidence_manifest(data: Dict[str, Any]) -> Dict[str, List[Dict[str, Any]]]:
    claims: List[Dict[str, Any]] = []
    detail = data.get("product_detail") or {}
    traffic_terms = _as_list(data.get("product_traffic_terms"))
    reviews = _as_list(data.get("product_reviews"))
    competitor_keywords = _as_list(data.get("competitor_product_keywords"))
    trend = data.get("product_trend")
    analysis = data.get("analysis") or {}

    rating = detail.get("rating") or detail.get("评分")
    if _has_value(rating):
        claims.append(_claim(
            "listing-product-rating",
            f"产品评分为 {rating}",
            "source_data",
            "data/product_detail.json",
            "$.rating",
            f"rating: {rating}",
        ))

    price = detail.get("price") or detail.get("价格")
    if _has_value(price):
        claims.append(_claim(
            "listing-product-price",
            f"产品价格为 {price}",
            "source_data",
            "data/product_detail.json",
            "$.price",
            f"price: {price}",
        ))

    if traffic_terms:
        claims.append(_claim(
            "listing-traffic-keyword-count",
            f"产品流量词样本数为 {len(traffic_terms)}",
            "computed_metric",
            "data/product_traffic_terms.json",
            "$",
            f"traffic_terms: {len(traffic_terms)}",
        ))

    if competitor_keywords:
        claims.append(_claim(
            "listing-competitor-keyword-count",
            f"竞品关键词布局样本数为 {len(competitor_keywords)}",
            "computed_metric",
            "data/competitor_product_keywords.json",
            "$",
            f"competitor_keywords: {len(competitor_keywords)}",
        ))

    if reviews:
        negative_count = sum(1 for review in reviews if float(review.get("rating", review.get("评星", 5)) or 5) <= 3)
        claims.append(_claim(
            "listing-review-sample",
            f"评论样本为 {len(reviews)} 条，其中低星评论 {negative_count} 条",
            "computed_metric",
            "data/product_reviews.json",
            "$",
            f"reviews: {len(reviews)}, negative: {negative_count}",
        ))

    if _has_value(trend):
        claims.append(_claim(
            "listing-trend-source",
            "历史销量/价格/排名趋势来自 Sorftime product_trend",
            "source_data",
            "data/product_trend.json",
            "$",
        ))

    strategy = analysis.get("strategy") or analysis.get("listing_strategy") or analysis.get("反击建议")
    if _has_value(strategy):
        claims.append(_claim(
            "listing-strategy-judgment",
            "竞品策略和反击建议来自智能体综合判断",
            "agent_judgment",
            "data/analysis.json",
            "$.strategy",
            str(strategy),
        ))

    opportunity = analysis.get("opportunity") or analysis.get("market_opportunity") or analysis.get("市场机会")
    if _has_value(opportunity):
        claims.append(_claim(
            "listing-market-opportunity",
            "市场机会识别来自产品、关键词和评论的综合判断",
            "agent_judgment",
            "data/analysis.json",
            "$.opportunity",
            str(opportunity),
        ))

    return {"claims": claims}


def write_evidence_manifest(output_dir: str | Path) -> bool:
    output_path = Path(output_dir)
    data_dir = output_path / "data"
    data = {
        "product_detail": _load_json_if_exists(data_dir / "product_detail.json"),
        "product_reviews": _load_json_if_exists(data_dir / "product_reviews.json"),
        "product_traffic_terms": _load_json_if_exists(data_dir / "product_traffic_terms.json"),
        "competitor_product_keywords": _load_json_if_exists(data_dir / "competitor_product_keywords.json"),
        "product_trend": _load_json_if_exists(data_dir / "product_trend.json"),
        "analysis": _load_json_if_exists(data_dir / "analysis.json"),
    }
    manifest = build_evidence_manifest({key: value for key, value in data.items() if value is not None})
    if not manifest["claims"]:
        return False

    (output_path / "evidence.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return True


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate amazon-analyse evidence.json")
    parser.add_argument("output_dir", help="amazon-analyse report directory")
    args = parser.parse_args()
    if write_evidence_manifest(args.output_dir):
        print("evidence.json generated")
        return 0
    print("evidence.json not generated: missing data files or claims")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
