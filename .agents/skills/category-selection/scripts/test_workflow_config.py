#!/usr/bin/env python3
import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))

import workflow


class CategoryWorkflowConfigTests(unittest.TestCase):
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
                self.assertEqual(workflow.get_mcp_key(), "fresh-env-key")

    def test_reads_codex_config_when_mcp_json_is_absent(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self._write_project(root)
            codex_dir = root / ".codex"
            codex_dir.mkdir()
            (codex_dir / "config.toml").write_text(
                '\n'.join(
                    [
                        "[mcp_servers.sorftime]",
                        'url = "https://mcp.sorftime.com?key=codex-config-key"',
                    ]
                ),
                encoding="utf-8",
            )

            with self._module_file_under(root), patch.dict(
                os.environ,
                {"SORFTIME_MCP_KEY": ""},
                clear=False,
            ):
                self.assertEqual(workflow.get_mcp_key(), "codex-config-key")

    def test_full_mcp_url_env_value_is_normalized(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self._write_project(root)

            with self._module_file_under(root), patch.dict(
                os.environ,
                {
                    "SORFTIME_MCP_KEY": "https://mcp.sorftime.com?key=url-value-key",
                },
                clear=False,
            ):
                self.assertEqual(workflow.get_mcp_key(), "url-value-key")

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
                self.assertEqual(workflow.get_mcp_key(), "")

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
                self.assertEqual(workflow.get_mcp_key(), "")

    def test_curl_request_sends_sse_accept_header(self):
        captured = {}

        def fake_run(cmd, **kwargs):
            captured["cmd"] = cmd

            class Result:
                stdout = ""

            return Result()

        with patch.object(workflow, "MCP_URL", "https://mcp.sorftime.com?key=test-key"), patch(
            "workflow.subprocess.run", fake_run
        ):
            workflow.CategoryAnalysisWorkflow("Sofas", "US")._curl_request(
                "category_report", {"amzSite": "US", "nodeId": "123"}
            )

        self.assertIn("Accept: application/json, text/event-stream", captured["cmd"])

    def test_category_search_uses_current_sorftime_schema(self):
        workflow_instance = workflow.CategoryAnalysisWorkflow("helium tank for balloons", "US")
        calls = []

        def fake_curl_request(tool_name, arguments):
            calls.append((tool_name, arguments))
            return {"text": '{"Name":"Party Balloons","NodeId":"274321011"}'}

        workflow_instance._curl_request = fake_curl_request

        self.assertTrue(workflow_instance.step1_search_category())
        self.assertEqual(
            calls,
            [
                (
                    "category_name_search",
                    {"amzSite": "US", "categoryName": "helium tank for balloons"},
                )
            ],
        )

    def test_workflow_output_dir_uses_unique_run_timestamp(self):
        class FixedDatetime(workflow.datetime):
            @classmethod
            def now(cls):
                return cls(2026, 6, 26, 19, 25, 30)

        instance = workflow.CategoryAnalysisWorkflow("helium tank for balloons", "US")
        with tempfile.TemporaryDirectory() as tmp, patch.object(workflow, "PROJECT_ROOT", tmp), patch.object(workflow, "datetime", FixedDatetime):
            instance.setup_output_dir()

            self.assertEqual(
                Path(instance.output_dir).relative_to(tmp).as_posix(),
                "category-reports/helium_tank_for_balloons_US_20260626_192530",
            )

    def test_workflow_output_dir_uses_ascii_slug_for_non_english_category(self):
        class FixedDatetime(workflow.datetime):
            @classmethod
            def now(cls):
                return cls(2026, 6, 26, 19, 25, 30)

        instance = workflow.CategoryAnalysisWorkflow("氦气球罐", "US")
        with tempfile.TemporaryDirectory() as tmp, patch.object(workflow, "PROJECT_ROOT", tmp), patch.object(workflow, "datetime", FixedDatetime):
            instance.setup_output_dir()

            relative = Path(instance.output_dir).relative_to(tmp).as_posix()
            self.assertRegex(relative, r"^category-reports/category_[a-f0-9]{10}_US_20260626_192530$")
            self.assertTrue(relative.isascii())

    def _write_project(self, root: Path):
        (root / "package.json").write_text("{}", encoding="utf-8")

    def _write_mcp(self, root: Path, key: str):
        (root / ".mcp.json").write_text(
            json.dumps({"mcpServers": {"sorftime": {"url": f"https://mcp.sorftime.com?key={key}"}}}),
            encoding="utf-8",
        )

    def _module_file_under(self, root: Path):
        fake_file = root / ".agents" / "skills" / "category-selection" / "scripts" / "workflow.py"
        fake_file.parent.mkdir(parents=True)
        fake_file.write_text("", encoding="utf-8")
        return patch.object(workflow, "__file__", str(fake_file))


if __name__ == "__main__":
    unittest.main()
