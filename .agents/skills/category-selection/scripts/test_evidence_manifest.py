#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import json
import tempfile
import unittest
from pathlib import Path

from evidence_manifest import build_evidence_manifest, write_evidence_manifest
from workflow import generate_markdown_report


class CategoryEvidenceManifestTests(unittest.TestCase):
    def test_builds_source_computed_and_judgment_claims(self):
        data = {
            "Top100产品": [{"ASIN": "B000000001", "月销量": 100, "价格": 19.99}],
            "类目统计报告": {"top100产品月销额": 123456},
        }
        scores = {"市场规模": 17, "增长潜力": 18, "进入壁垒": 12}

        manifest = build_evidence_manifest(data, scores, 72)
        kinds = {claim["kind"] for claim in manifest["claims"]}

        self.assertIn("source_data", kinds)
        self.assertIn("computed_metric", kinds)
        self.assertIn("agent_judgment", kinds)
        self.assertTrue(any(claim["id"] == "category-total-score" for claim in manifest["claims"]))
        self.assertTrue(any(claim["sourceFilePath"] == "scores.json" for claim in manifest["claims"]))

    def test_write_creates_evidence_json(self):
        with tempfile.TemporaryDirectory() as temp_dir:
            wrote = write_evidence_manifest(Path(temp_dir), {"Top100产品": [{}]}, {"市场规模": 10}, 50)

            self.assertTrue(wrote)
            manifest = json.loads((Path(temp_dir) / "evidence.json").read_text(encoding="utf-8"))
            self.assertTrue(manifest["claims"])

    def test_markdown_report_labels_source_computed_and_judgment(self):
        data = {
            "Top100产品": [
                {"ASIN": "B000000001", "标题": "Sample", "价格": 19.99, "月销量": 100, "月销额": 1999, "评论数": 50, "星级": 4.5, "品牌": "BrandA"}
            ],
            "类目统计报告": {"top100产品月销额": 1999},
        }
        scores = {"市场规模": 10, "增长潜力": 18, "竞争烈度": 18, "进入壁垒": 12, "利润空间": 4}

        report = generate_markdown_report(data, scores, 62, "Sample Category", "US")

        self.assertIn("## 证据与口径", report)
        self.assertIn("数据源", report)
        self.assertIn("脚本统计", report)
        self.assertIn("AI 判断", report)
        self.assertIn("进入壁垒", report)


if __name__ == "__main__":
    unittest.main()
