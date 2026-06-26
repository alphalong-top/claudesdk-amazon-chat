#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json
import tempfile
import unittest
from pathlib import Path

from evidence_manifest import build_evidence_manifest, write_evidence_manifest


class EvidenceManifestTests(unittest.TestCase):
    def test_builds_source_computed_and_agent_judgment_claims(self):
        data = {
            "market_overview": {"top100_monthly_sales": 12345, "avg_price": 29.9},
            "decision": {"overall_score": 6.8, "verdict": "谨慎进入"},
            "voc_analysis": {"dimensions": [{"dimension": "泄漏", "frequency": 12}]},
            "barriers": [{"type": "认证壁垒", "level": "高"}],
        }

        manifest = build_evidence_manifest(data)
        kinds = {claim["kind"] for claim in manifest["claims"]}

        self.assertIn("source_data", kinds)
        self.assertIn("computed_metric", kinds)
        self.assertIn("agent_judgment", kinds)
        self.assertTrue(any(claim["id"] == "decision-overall-score" for claim in manifest["claims"]))
        self.assertTrue(any(claim["jsonPath"] == "$.voc_analysis.dimensions" for claim in manifest["claims"]))

    def test_adds_raw_source_claims_for_agent_judgments_when_raw_files_exist(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            output_dir = Path(temp_dir)
            raw_dir = output_dir / "raw"
            raw_dir.mkdir()
            (raw_dir / "top100.json").write_text("[]", encoding="utf-8")
            (raw_dir / "helium_tank_candidates.json").write_text("[]", encoding="utf-8")
            (raw_dir / "competitor_reviews.json").write_text("{}", encoding="utf-8")
            (raw_dir / "keywords.json").write_text("{}", encoding="utf-8")
            data = {
                "market_overview": {"top100_monthly_sales": 12345, "avg_price": 29.9},
                "keywords": {"helium tank": {"monthly_search": 12000}},
                "price_ranges": [{"range": "$30-45", "count": 4}],
                "product_types": [{"type": "中罐 50-60球", "count": 6}],
                "competitors": [{"asin": "B000000001", "monthly_sales": 100}],
                "cross_analysis": {"price_type_matrix": [{"price_range": "$30-45"}]},
                "decision": {"overall_score": 6.8, "verdict": "谨慎进入", "dimensions": [{"dimension": "风险"}]},
                "voc_analysis": {"dimensions": [{"dimension": "泄漏", "frequency": 12}]},
                "barriers": [{"type": "认证壁垒", "level": "高"}],
                "product_matrix": [{"tier": "Tier 1", "positioning": "中罐"}],
                "data_quality_notes": ["原始类目 Top100 不直接代表氦气罐。"],
            }

            manifest = build_evidence_manifest(data, output_dir)
            claims = {claim["id"]: claim for claim in manifest["claims"]}

            self.assertEqual(claims["market-source-products"]["kind"], "source_data")
            self.assertEqual(claims["market-source-products"]["sourceFilePath"], "raw/helium_tank_candidates.json")
            self.assertEqual(claims["cross-source-products"]["sourceFilePath"], "raw/helium_tank_candidates.json")
            self.assertEqual(claims["voc-raw-reviews"]["kind"], "source_data")
            self.assertEqual(claims["voc-raw-reviews"]["sourceFilePath"], "raw/competitor_reviews.json")
            self.assertEqual(claims["decision-source-voc"]["sourceFilePath"], "raw/competitor_reviews.json")
            self.assertEqual(claims["decision-source-keywords"]["sourceFilePath"], "raw/keywords.json")
            self.assertEqual(claims["scope-source-category-top100"]["sourceFilePath"], "raw/top100.json")
            self.assertEqual(claims["scope-source-filtered-products"]["sourceFilePath"], "raw/helium_tank_candidates.json")
            self.assertEqual(claims["keyword-source-raw"]["sourceFilePath"], "raw/keywords.json")
            self.assertEqual(claims["price-range-distribution"]["jsonPath"], "$.price_ranges")
            self.assertEqual(claims["product-type-distribution"]["jsonPath"], "$.product_types")
            self.assertEqual(claims["competitor-source-products"]["sourceFilePath"], "raw/helium_tank_candidates.json")
            self.assertEqual(claims["product-matrix-recommendations"]["kind"], "agent_judgment")
            self.assertEqual(claims["product-matrix-source-reviews"]["sourceFilePath"], "raw/competitor_reviews.json")

    def test_write_does_not_overwrite_existing_manifest(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            output_dir = Path(temp_dir)
            evidence_path = output_dir / "evidence.json"
            evidence_path.write_text(json.dumps({"claims": [{"id": "manual"}]}), encoding="utf-8")

            wrote = write_evidence_manifest(output_dir, {"decision": {"overall_score": 7}}, overwrite=False)

            self.assertFalse(wrote)
            self.assertEqual(json.loads(evidence_path.read_text(encoding="utf-8"))["claims"][0]["id"], "manual")

    def test_write_creates_manifest_when_missing(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            output_dir = Path(temp_dir)

            wrote = write_evidence_manifest(output_dir, {"decision": {"overall_score": 7}}, overwrite=False)

            self.assertTrue(wrote)
            manifest = json.loads((output_dir / "evidence.json").read_text(encoding="utf-8"))
            self.assertTrue(manifest["claims"])


if __name__ == "__main__":
    unittest.main()
