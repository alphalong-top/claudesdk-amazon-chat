#!/usr/bin/env python3
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import api_client
import collect_data
from api_client import SorftimeClient


class SorftimeConfigTests(unittest.TestCase):
    def _non_mcp_sorftime_env_name(self):
        return "SORFTIME_" + "API_" + "KEY"

    def _retired_legacy_env_name(self):
        return "TIKHUB_" + "TOKEN"

    def test_env_sorftime_mcp_key_overrides_stale_mcp_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self._write_project(root)
            self._write_mcp(root, "stale-file-key")

            with self._module_file_under(root), patch.dict(
                os.environ,
                {"SORFTIME_MCP_KEY": "fresh-env-key"},
                clear=False,
            ):
                self.assertEqual(api_client.get_mcp_key(), "fresh-env-key")

    def test_reads_official_servers_config_shape(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self._write_project(root)
            (root / ".mcp.json").write_text(
                json.dumps(
                    {
                        "servers": {
                            "Sorftime MCP": {
                                "type": "streamable-http",
                                "url": "https://mcp.sorftime.com?key=official-shape-key",
                            }
                        }
                    }
                ),
                encoding="utf-8",
            )

            with self._module_file_under(root), patch.dict(
                os.environ,
                {"SORFTIME_MCP_KEY": ""},
                clear=False,
            ):
                self.assertEqual(api_client.get_mcp_key(), "official-shape-key")

    def test_full_mcp_url_value_is_normalized_before_building_endpoint_url(self):
        client = SorftimeClient(mcp_key="https://mcp.sorftime.com?key=url-value-key")

        self.assertEqual(client.mcp_key, "url-value-key")
        self.assertEqual(client.mcp_url, "https://mcp.sorftime.com?key=url-value-key")

    def test_does_not_read_non_mcp_env_for_mcp_transport(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self._write_project(root)

            with self._module_file_under(root), patch.dict(
                os.environ,
                {
                    "SORFTIME_MCP_KEY": "",
                    self._non_mcp_sorftime_env_name(): "non-mcp-key-should-not-be-used",
                    self._retired_legacy_env_name(): "",
                },
                clear=False,
            ):
                with self.assertRaisesRegex(ValueError, "SORFTIME_MCP_KEY"):
                    api_client.get_mcp_key()

    def test_does_not_read_retired_legacy_env_for_mcp_transport(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self._write_project(root)

            with self._module_file_under(root), patch.dict(
                os.environ,
                {
                    "SORFTIME_MCP_KEY": "",
                    self._non_mcp_sorftime_env_name(): "",
                    self._retired_legacy_env_name(): "retired-token-should-not-be-used",
                },
                clear=False,
            ):
                with self.assertRaisesRegex(ValueError, "SORFTIME_MCP_KEY"):
                    api_client.get_mcp_key()

    def test_category_name_search_uses_current_sorftime_schema(self):
        client = SorftimeClient(mcp_key="dummy-key")
        calls = []

        def fake_call(tool_name, arguments):
            calls.append((tool_name, arguments))
            return [], ""

        client._call = fake_call

        client.search_category_by_product_name("US", "helium tank for balloons")

        self.assertEqual(
            calls,
            [
                (
                    "category_name_search",
                    {"amzSite": "US", "categoryName": "helium tank for balloons"},
                )
            ],
        )

    def test_keyword_tools_use_current_sorftime_site_schema(self):
        client = SorftimeClient(mcp_key="dummy-key")
        calls = []

        def fake_call(tool_name, arguments):
            calls.append((tool_name, arguments))
            return {}, ""

        client._call = fake_call

        client.get_keyword_detail("US", "helium tank")
        client.get_keyword_extends("US", "helium tank")

        self.assertEqual(
            calls,
            [
                ("keyword_detail", {"keywordSupportSite": "US", "keyword": "helium tank"}),
                ("keyword_extends", {"keywordSupportSite": "US", "keyword": "helium tank"}),
            ],
        )

    def test_potential_product_normalizes_legacy_monthly_sales_filters(self):
        client = SorftimeClient(mcp_key="dummy-key")
        calls = []

        def fake_call(tool_name, arguments):
            calls.append((tool_name, arguments))
            return {}, ""

        client._call = fake_call

        client.get_potential_products("US", "helium tank", monthlySales_min=500, monthlySales_max=5000)

        self.assertEqual(
            calls,
            [
                (
                    "potential_product",
                    {
                        "amzSite": "US",
                        "searchName": "helium tank",
                        "month_sales_volume_min": 500,
                        "month_sales_volume_max": 5000,
                    },
                )
            ],
        )

    def test_category_field_helpers_read_current_sorftime_variants(self):
        self.assertEqual(collect_data.get_category_node_id({"NodeId": "274321011"}), "274321011")
        self.assertEqual(collect_data.get_category_node_id({"nodeid": "274321011"}), "274321011")
        self.assertEqual(collect_data.get_category_name({"CategoryName": "Balloons"}), "Balloons")
        self.assertEqual(collect_data.get_category_name({"类目名称": "Balloons"}), "Balloons")

    def test_keyword_extends_accepts_list_response(self):
        class FakeClient:
            def get_keyword_extends(self, site, keyword):
                return ([{"关键词": "helium tank refill", "周搜索量": 120}], "")

        result = collect_data.get_keyword_extends_data(FakeClient(), "US", "helium tank")

        self.assertEqual(result["extends"], [{"关键词": "helium tank refill", "周搜索量": 120}])
        self.assertEqual(result["modifiers"], [{"word": "helium tank refill", "search_volume": 120}])

    def test_potential_products_accepts_list_response(self):
        class FakeClient:
            def get_potential_products(self, site, keyword, **filters):
                return (
                    [
                        {"产品ASIN码": "B0001", "品牌": "Brand A", "月销量": 1000, "价格": 24.99},
                        {"产品ASIN码": "B0002", "品牌": "Brand B", "月销量": 800, "价格": 19.99},
                    ],
                    "",
                )

        products = collect_data.find_potential_products(FakeClient(), "US", "helium tank", max_products=1)

        self.assertEqual(products, [{"产品ASIN码": "B0001", "品牌": "Brand A", "月销量": 1000, "价格": 24.99}])

    def _write_project(self, root: Path):
        (root / "package.json").write_text("{}", encoding="utf-8")

    def _write_mcp(self, root: Path, key: str):
        (root / ".mcp.json").write_text(
            json.dumps({"mcpServers": {"sorftime": {"url": f"https://mcp.sorftime.com?key={key}"}}}),
            encoding="utf-8",
        )

    def _module_file_under(self, root: Path):
        fake_file = root / ".agents" / "skills" / "product-research" / "scripts" / "api_client.py"
        fake_file.parent.mkdir(parents=True)
        fake_file.write_text("", encoding="utf-8")
        return patch.object(api_client, "__file__", str(fake_file))


if __name__ == "__main__":
    unittest.main()
