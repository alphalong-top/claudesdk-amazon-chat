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
