#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import unittest

from generate_markdown_report import build_report_content


class GenerateMarkdownReportTest(unittest.TestCase):
    def test_report_declares_evidence_and_provenance(self):
        content = build_report_content(
            "B012345678",
            "US",
            [{"keyword": "helium tank", "search_volume": 12000, "cpc": 1.4}],
            {"CORE": ["helium tank"]},
            {
                "total_keywords": 1,
                "total_search_volume": 12000,
                "avg_cpc": 1.4,
                "total_categorized": 1,
                "category_stats": {
                    "CORE": {
                        "count": 1,
                        "percentage": 100,
                        "total_search_volume": 12000,
                        "avg_search_volume": 12000,
                    }
                },
            },
            {"product_name": "Helium Tank"},
        )

        self.assertIn("## 证据与口径", content)
        self.assertIn("数据源", content)
        self.assertIn("脚本统计", content)
        self.assertIn("AI 判断", content)
        self.assertIn("evidence.json", content)
        self.assertIn("AI 判断 + 脚本统计", content)


if __name__ == "__main__":
    unittest.main()
