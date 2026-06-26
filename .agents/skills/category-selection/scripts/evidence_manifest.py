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
        claims.append(_claim(
            "category-recommendation-source-products",
            "选品建议可追溯到 Top100 产品的价格、销量、评论和品牌样本",
            "source_data",
            "top_products.json",
            "$",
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
        concentration = stats.get("top3_brands_sales_volume_share")
        if _has_value(concentration):
            claims.append(_claim(
                "category-competition-concentration",
                f"头部品牌集中度来自 Sorftime 类目统计：{concentration}",
                "source_data",
                "data.json",
                "$.类目统计报告.top3_brands_sales_volume_share",
                str(concentration),
            ))
        low_reviews = stats.get("low_reviews_sales_volume_share")
        if _has_value(low_reviews):
            claims.append(_claim(
                "category-low-review-share",
                f"新品机会和评论门槛判断参考低评论产品占比：{low_reviews}",
                "source_data",
                "data.json",
                "$.类目统计报告.low_reviews_sales_volume_share",
                str(low_reviews),
            ))
        amazon_share = stats.get("amazonOwned_sales_volume_share")
        if _has_value(amazon_share):
            claims.append(_claim(
                "category-amazon-owned-share",
                f"平台自营风险参考 Amazon 自营销量占比：{amazon_share}",
                "source_data",
                "data.json",
                "$.类目统计报告.amazonOwned_sales_volume_share",
                str(amazon_share),
            ))
        if _has_value(stats):
            claims.append(_claim(
                "category-risk-source-stats",
                "风险提示可追溯到类目集中度、评论门槛和自营占比统计",
                "source_data",
                "data.json",
                "$.类目统计报告",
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
