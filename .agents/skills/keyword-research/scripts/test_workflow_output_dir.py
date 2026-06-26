#!/usr/bin/env python3
# -*- coding: utf-8 -*-
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import workflow


class KeywordWorkflowOutputDirTest(unittest.TestCase):
    def test_output_dir_uses_unique_run_timestamp(self):
        class FixedDatetime(workflow.datetime):
            @classmethod
            def now(cls):
                return cls(2026, 6, 26, 19, 25, 30)

        instance = workflow.KeywordResearchWorkflow("B012345678", "US")
        with tempfile.TemporaryDirectory() as tmp, patch.object(workflow, "PROJECT_ROOT", tmp), patch.object(workflow, "datetime", FixedDatetime):
            instance.setup_output_dir()

            self.assertEqual(
                Path(instance.output_dir).relative_to(tmp).as_posix(),
                "keyword-reports/B012345678_US_20260626_192530",
            )


if __name__ == "__main__":
    unittest.main()
