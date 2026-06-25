#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json
import tempfile
import unittest
from pathlib import Path

from evidence_manifest import build_evidence_manifest, write_evidence_manifest


class AmazonAnalyseEvidenceManifestTest(unittest.TestCase):
    def test_builds_listing_analysis_evidence_claims(self):
        data = {
            "product_detail": {"title": "Helium Tank", "rating": 4.3, "price": 39.99},
            "product_traffic_terms": [{"keyword": "helium tank"}, {"keyword": "balloon helium"}],
            "product_reviews": [{"rating": 5}, {"rating": 2}],
            "analysis": {"strategy": "以派对场景词强化 Listing"},
        }

        manifest = build_evidence_manifest(data)
        kinds = {claim["kind"] for claim in manifest["claims"]}
        ids = {claim["id"] for claim in manifest["claims"]}

        self.assertIn("source_data", kinds)
        self.assertIn("computed_metric", kinds)
        self.assertIn("agent_judgment", kinds)
        self.assertIn("listing-product-rating", ids)
        self.assertIn("listing-traffic-keyword-count", ids)
        self.assertIn("listing-strategy-judgment", ids)

    def test_write_evidence_manifest_reads_data_directory(self):
        with tempfile.TemporaryDirectory() as tmp:
            output_dir = Path(tmp)
            data_dir = output_dir / "data"
            data_dir.mkdir()
            (data_dir / "product_detail.json").write_text(json.dumps({"rating": 4.3}), encoding="utf-8")
            (data_dir / "product_traffic_terms.json").write_text(json.dumps([{"keyword": "helium tank"}]), encoding="utf-8")

            wrote = write_evidence_manifest(output_dir)

            self.assertTrue(wrote)
            manifest = json.loads((output_dir / "evidence.json").read_text(encoding="utf-8"))
            self.assertGreaterEqual(len(manifest["claims"]), 2)


if __name__ == "__main__":
    unittest.main()
