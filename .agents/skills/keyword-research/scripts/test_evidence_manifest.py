#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json
import tempfile
import unittest
from pathlib import Path

from evidence_manifest import build_evidence_manifest, write_evidence_manifest


class KeywordEvidenceManifestTest(unittest.TestCase):
    def test_builds_source_computed_and_agent_judgment_claims(self):
        keywords = [
            {"keyword": "helium tank", "search_volume": 12000, "cpc": 1.4},
            {"keyword": "balloon helium", "search_volume": 8000, "cpc": 1.1},
        ]
        categorized = {
            "CORE": ["helium tank"],
            "SCENARIO": ["balloon helium"],
            "NEGATIVE": [],
        }
        product_info = {"product_name": "Helium Tank"}

        manifest = build_evidence_manifest("B012345678", "US", keywords, categorized, product_info)
        kinds = {claim["kind"] for claim in manifest["claims"]}
        ids = {claim["id"] for claim in manifest["claims"]}

        self.assertIn("source_data", kinds)
        self.assertIn("computed_metric", kinds)
        self.assertIn("agent_judgment", kinds)
        self.assertIn("keyword-raw-count", ids)
        self.assertIn("keyword-total-search-volume", ids)
        self.assertIn("keyword-classification", ids)
        self.assertIn("keyword-ad-strategy", ids)
        self.assertTrue(any(claim["sourceFilePath"] == "keywords_raw.json" for claim in manifest["claims"]))

    def test_write_evidence_manifest_creates_evidence_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            output_dir = Path(tmp)
            wrote = write_evidence_manifest(
                output_dir,
                "B012345678",
                "US",
                [{"keyword": "helium tank", "search_volume": 12000, "cpc": 1.4}],
                {"CORE": ["helium tank"]},
                {},
            )

            self.assertTrue(wrote)
            evidence_path = output_dir / "evidence.json"
            self.assertTrue(evidence_path.exists())
            manifest = json.loads(evidence_path.read_text(encoding="utf-8"))
            self.assertGreaterEqual(len(manifest["claims"]), 3)


if __name__ == "__main__":
    unittest.main()
