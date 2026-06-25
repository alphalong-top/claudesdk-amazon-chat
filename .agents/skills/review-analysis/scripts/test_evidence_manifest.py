#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json
import tempfile
import unittest
from pathlib import Path

from evidence_manifest import build_evidence_manifest, write_evidence_manifest


class ReviewEvidenceManifestTest(unittest.TestCase):
    def test_builds_review_evidence_claims(self):
        analysis = {
            "product": {"title": "Wireless Earbuds", "rating": 4.1},
            "summary": {"total_reviews": 100, "negative_review_count": 24},
            "pain_points": [
                {
                    "category": "电子模块故障",
                    "count": 10,
                    "percentage": 41.7,
                    "root_cause": "充电触点接触不稳定",
                    "recommendations": ["加强充电盒触点质检"],
                    "quotes": ["left earbud stopped charging"],
                }
            ],
        }

        manifest = build_evidence_manifest(analysis)
        kinds = {claim["kind"] for claim in manifest["claims"]}
        ids = {claim["id"] for claim in manifest["claims"]}

        self.assertIn("source_data", kinds)
        self.assertIn("computed_metric", kinds)
        self.assertIn("agent_judgment", kinds)
        self.assertIn("review-product-rating", ids)
        self.assertIn("review-negative-sample-size", ids)
        self.assertIn("review-pain-point-summary", ids)

    def test_write_evidence_manifest_from_analysis_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            output_dir = Path(tmp)
            data_dir = output_dir / "data"
            data_dir.mkdir()
            (data_dir / "negative_reviews_analysis.json").write_text(json.dumps({
                "summary": {"negative_review_count": 3},
                "pain_points": [{"category": "描述不符", "count": 2}],
            }), encoding="utf-8")

            wrote = write_evidence_manifest(output_dir)

            self.assertTrue(wrote)
            manifest = json.loads((output_dir / "evidence.json").read_text(encoding="utf-8"))
            self.assertGreaterEqual(len(manifest["claims"]), 2)


if __name__ == "__main__":
    unittest.main()
