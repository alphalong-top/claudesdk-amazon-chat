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


def _claim(
    claim_id: str,
    text: str,
    kind: str,
    json_path: str,
    quote: str = "",
    source_file_path: str = "data.json",
) -> Dict[str, Any]:
    return {
        "id": claim_id,
        "text": text,
        "kind": kind,
        "sourceFilePath": source_file_path,
        "jsonPath": json_path,
        "rowSelector": {},
        "quote": quote,
    }


def _first_existing(output_dir: str | Path | None, candidates: List[str]) -> str:
    if output_dir is None:
        return ""
    root = Path(output_dir)
    for candidate in candidates:
        if (root / candidate).exists():
            return candidate
    raw_dir = root / "raw"
    if raw_dir.exists():
        for pattern in candidates:
            if "*" not in pattern:
                continue
            matches = sorted(raw_dir.glob(Path(pattern).name))
            if matches:
                return f"raw/{matches[0].name}"
    return ""


def build_evidence_manifest(data: Dict[str, Any], output_dir: str | Path | None = None) -> Dict[str, List[Dict[str, Any]]]:
    claims: List[Dict[str, Any]] = []
    category_top100_source = _first_existing(output_dir, ["raw/top100.json"])
    product_sample_source = _first_existing(output_dir, [
        "raw/helium_tank_candidates.json",
        "raw/potential_products.json",
        "raw/top100.json",
    ])
    product_detail_source = _first_existing(output_dir, ["raw/helium_tank_product_details.json"])
    keyword_source = _first_existing(output_dir, ["raw/keywords.json", "raw/keyword_extends.json"])
    review_source = _first_existing(output_dir, ["raw/competitor_reviews.json", "raw/*negative_reviews.json"])
    category_mapping_source = _first_existing(output_dir, ["raw/category_search_from_product_name_*.json", "raw/category_info.json"])

    notes = data.get("data_quality_notes")
    if _has_value(notes):
        claims.append(_claim(
            "scope-data-quality-notes",
            "数据口径说明来自本次工作流记录的数据质量备注",
            "agent_judgment",
            "$.data_quality_notes",
        ))
        if category_top100_source:
            claims.append(_claim(
                "scope-source-category-top100",
                "原始类目 Top100 可用于核对搜索意图污染和类目映射偏差",
                "source_data",
                "$",
                source_file_path=category_top100_source,
            ))
        if product_sample_source:
            claims.append(_claim(
                "scope-source-filtered-products",
                "有效样本口径可追溯到筛选后的原始产品样本",
                "source_data",
                "$",
                source_file_path=product_sample_source,
            ))
        if category_mapping_source:
            claims.append(_claim(
                "scope-source-category-mapping",
                "关键词到类目的映射可追溯到 Sorftime 类目搜索原始返回",
                "source_data",
                "$",
                source_file_path=category_mapping_source,
            ))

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
        if product_sample_source:
            claims.append(_claim(
                "market-source-products",
                "市场销量、价格、集中度等结论可追溯到原始产品样本",
                "source_data",
                "$",
                source_file_path=product_sample_source,
            ))
        if keyword_source and _has_value(overview.get("keyword_monthly_search")):
            claims.append(_claim(
                "market-source-keywords",
                "关键词搜索量和流量判断可追溯到原始关键词数据",
                "source_data",
                "$",
                source_file_path=keyword_source,
            ))

    keywords = data.get("keywords")
    if _has_value(keywords):
        claims.append(_claim(
            "keyword-demand-summary",
            "关键词需求表来自关键词搜索量、CPC 和竞品数量统计",
            "computed_metric",
            "$.keywords",
        ))
        if keyword_source:
            claims.append(_claim(
                "keyword-source-raw",
                "关键词需求和流量污染判断可追溯到原始关键词数据",
                "source_data",
                "$",
                source_file_path=keyword_source,
            ))

    if _has_value(data.get("price_ranges")):
        claims.append(_claim(
            "price-range-distribution",
            "价格带分布来自有效产品样本的脚本统计",
            "computed_metric",
            "$.price_ranges",
        ))
        if product_sample_source:
            claims.append(_claim(
                "price-source-products",
                "价格带统计可追溯到筛选后的原始产品样本",
                "source_data",
                "$",
                source_file_path=product_sample_source,
            ))

    if _has_value(data.get("product_types")):
        claims.append(_claim(
            "product-type-distribution",
            "规格类型分布来自有效产品样本的脚本统计",
            "computed_metric",
            "$.product_types",
        ))
        if product_sample_source:
            claims.append(_claim(
                "product-type-source-products",
                "规格类型统计可追溯到筛选后的原始产品样本",
                "source_data",
                "$",
                source_file_path=product_sample_source,
            ))

    if _has_value(data.get("competitors")):
        claims.append(_claim(
            "competitor-table-summary",
            "代表竞品表来自有效样本的销量、价格、评论和星级整理",
            "computed_metric",
            "$.competitors",
        ))
        if product_sample_source:
            claims.append(_claim(
                "competitor-source-products",
                "代表竞品可追溯到筛选后的原始产品样本",
                "source_data",
                "$",
                source_file_path=product_sample_source,
            ))
        if product_detail_source:
            claims.append(_claim(
                "competitor-source-details",
                "代表竞品详情可追溯到原始商品详情返回",
                "source_data",
                "$",
                source_file_path=product_detail_source,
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
        if product_sample_source:
            claims.append(_claim(
                "decision-source-products",
                "选品决策参考了原始产品样本、销量、价格和竞争集中度",
                "source_data",
                "$",
                source_file_path=product_sample_source,
            ))
        if review_source:
            claims.append(_claim(
                "decision-source-voc",
                "选品决策参考了原始竞品差评样本",
                "source_data",
                "$",
                source_file_path=review_source,
            ))
        if keyword_source:
            claims.append(_claim(
                "decision-source-keywords",
                "选品决策参考了原始关键词搜索和竞争数据",
                "source_data",
                "$",
                source_file_path=keyword_source,
            ))

    voc = data.get("voc_analysis") or {}
    if isinstance(voc, dict) and _has_value(voc.get("dimensions")):
        claims.append(_claim(
            "voc-dimensions",
            "VOC 总结来自差评维度归类",
            "agent_judgment",
            "$.voc_analysis.dimensions",
        ))
        if review_source:
            claims.append(_claim(
                "voc-raw-reviews",
                "VOC 维度归类可追溯到原始竞品差评文本",
                "source_data",
                "$",
                source_file_path=review_source,
            ))

    barriers = data.get("barriers")
    if _has_value(barriers):
        claims.append(_claim(
            "entry-barriers",
            "进入壁垒评估来自结构化壁垒清单",
            "agent_judgment",
            "$.barriers",
        ))
        if product_sample_source:
            claims.append(_claim(
                "barriers-source-products",
                "进入壁垒评估参考了原始产品样本中的履约、价格、评论和卖家结构",
                "source_data",
                "$",
                source_file_path=product_sample_source,
            ))
        if review_source:
            claims.append(_claim(
                "barriers-source-reviews",
                "质量、售后和退货壁垒参考了原始差评文本",
                "source_data",
                "$",
                source_file_path=review_source,
            ))

    cross = data.get("cross_analysis") or {}
    if isinstance(cross, dict) and _has_value(cross.get("price_type_matrix")):
        claims.append(_claim(
            "cross-price-type-matrix",
            "价格与产品类型交叉分析来自脚本统计矩阵",
            "computed_metric",
            "$.cross_analysis.price_type_matrix",
        ))
        if product_sample_source:
            claims.append(_claim(
                "cross-source-products",
                "价格与规格交叉分析可追溯到原始产品样本",
                "source_data",
                "$",
                source_file_path=product_sample_source,
            ))

    matrix = data.get("product_matrix")
    if _has_value(matrix):
        claims.append(_claim(
            "product-matrix-recommendations",
            "产品矩阵建议来自市场分布、VOC 痛点和履约壁垒的综合判断",
            "agent_judgment",
            "$.product_matrix",
        ))
        if product_sample_source:
            claims.append(_claim(
                "product-matrix-source-products",
                "产品矩阵建议参考了有效产品样本中的规格、价格和销量",
                "source_data",
                "$",
                source_file_path=product_sample_source,
            ))
        if review_source:
            claims.append(_claim(
                "product-matrix-source-reviews",
                "产品矩阵建议参考了原始差评中的容量、浮空时间和阀门痛点",
                "source_data",
                "$",
                source_file_path=review_source,
            ))

    return {"claims": claims}


def write_evidence_manifest(output_dir: str | Path, data: Dict[str, Any], overwrite: bool = False) -> bool:
    output_path = Path(output_dir) / "evidence.json"
    if output_path.exists() and not overwrite:
        return False

    manifest = build_evidence_manifest(data, output_dir)
    if not manifest["claims"]:
        return False

    output_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    return True
