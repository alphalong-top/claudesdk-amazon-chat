import { strict as assert } from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  AMAZONCHAT_WEB_SKILLS,
  buildWebAgentEnv,
  ensureWebAgentWorkspace,
  syncWebAgentReportsToRepo,
} from "./web-agent-workspace.js";

function makeSkill(root: string, name: string, extraFiles: Record<string, string> = {}) {
  const skillDir = path.join(root, ".agents", "skills", name);
  fs.mkdirSync(skillDir, { recursive: true });
  fs.writeFileSync(path.join(skillDir, "SKILL.md"), `# ${name}\n`, "utf8");
  for (const [relativePath, content] of Object.entries(extraFiles)) {
    const filePath = path.join(skillDir, relativePath);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, content, "utf8");
  }
}

test("web agent workspace contains only browser business context", () => {
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "amazonchat-web-agent-src-"));
  const workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), "amazonchat-web-agent-dst-"));
  try {
    fs.mkdirSync(path.join(repoRoot, ".trellis"), { recursive: true });
    fs.mkdirSync(path.join(repoRoot, ".git"), { recursive: true });
    fs.writeFileSync(path.join(repoRoot, "AGENTS.md"), "local dev Trellis instructions", "utf8");
    fs.writeFileSync(path.join(repoRoot, "package.json"), "{\"type\":\"module\"}", "utf8");

    for (const skill of AMAZONCHAT_WEB_SKILLS) {
      makeSkill(repoRoot, skill, {
        "scripts/workflow.py": "print('ok')\n",
        "scripts/test_workflow.py": "print('test')\n",
        "scripts/__pycache__/cached.pyc": "cache",
      });
    }
    makeSkill(repoRoot, "trellis-start");

    const workspace = ensureWebAgentWorkspace({ repoRoot, workspaceRoot });

    assert.equal(workspace, workspaceRoot);
    assert.equal(fs.existsSync(path.join(workspace, "AGENTS.md")), true);
    assert.equal(fs.existsSync(path.join(workspace, ".trellis")), false);
    assert.equal(fs.existsSync(path.join(workspace, ".git")), false);
    assert.equal(fs.existsSync(path.join(workspace, "package.json")), false);
    assert.equal(fs.existsSync(path.join(workspace, ".mcp.json")), false);
    assert.equal(fs.existsSync(path.join(workspace, ".codex", "config.toml")), false);
    assert.equal(fs.existsSync(path.join(workspace, ".agents", "skills", "trellis-start")), false);

    for (const skill of AMAZONCHAT_WEB_SKILLS) {
      assert.equal(fs.existsSync(path.join(workspace, ".agents", "skills", skill, "SKILL.md")), true);
      assert.equal(fs.existsSync(path.join(workspace, ".agents", "skills", skill, "scripts", "workflow.py")), true);
      assert.equal(fs.existsSync(path.join(workspace, ".agents", "skills", skill, "scripts", "test_workflow.py")), false);
      assert.equal(fs.existsSync(path.join(workspace, ".agents", "skills", skill, "scripts", "__pycache__")), false);
    }

    for (const reportDir of [
      "reports",
      "review-analysis-reports",
      "category-reports",
      "keyword-reports",
      "product-research-reports",
      "uploads",
    ]) {
      assert.equal(fs.existsSync(path.join(workspace, reportDir)), true);
    }
  } finally {
    fs.rmSync(repoRoot, { recursive: true, force: true });
    fs.rmSync(workspaceRoot, { recursive: true, force: true });
  }
});

test("web agent env is controlled and keeps secrets in process env only", () => {
  const workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), "amazonchat-web-agent-env-"));
  const env = buildWebAgentEnv(
    {
      provider: "codex",
      model: "gpt-5.5",
      providerApiKey: "provider-secret",
      sorftimeMcpKey: "sorftime-secret",
      baseUrl: "https://openai.example/v1",
    },
    {
      PATH: "/usr/bin",
      HOME: "/home/service",
      GIT_DIR: "/repo/.git",
      PYTHONPATH: "/repo",
      npm_lifecycle_event: "test",
      OPENAI_API_KEY: "server-env-secret",
    },
    workspaceRoot,
  );

  assert.equal(env.PATH, "/usr/bin");
  assert.equal(env.HOME, path.join(workspaceRoot, ".home"));
  assert.equal(env.CODEX_HOME, path.join(workspaceRoot, ".home", ".codex"));
  assert.equal(env.CODEX_API_KEY, "provider-secret");
  assert.equal(env.OPENAI_API_KEY, "provider-secret");
  assert.equal(env.SORFTIME_MCP_KEY, "sorftime-secret");
  assert.equal(env.OPENAI_BASE_URL, "https://openai.example/v1");
  assert.equal(env.GIT_DIR, undefined);
  assert.equal(env.PYTHONPATH, undefined);
  assert.equal(env.npm_lifecycle_event, undefined);
  fs.rmSync(workspaceRoot, { recursive: true, force: true });
});

test("web agent reports are copied back to canonical report roots without overwriting", () => {
  const workspaceRoot = fs.mkdtempSync(path.join(os.tmpdir(), "amazonchat-web-agent-reports-"));
  const repoRoot = fs.mkdtempSync(path.join(os.tmpdir(), "amazonchat-web-agent-repo-"));
  try {
    const generatedReport = path.join(workspaceRoot, "product-research-reports", "helium_US_20260701_120000");
    fs.mkdirSync(generatedReport, { recursive: true });
    fs.writeFileSync(path.join(generatedReport, "report.md"), "# Generated\n", "utf8");

    const existingReport = path.join(repoRoot, "keyword-reports", "B001IV3PR0_US_20260701_120000");
    fs.mkdirSync(existingReport, { recursive: true });
    fs.writeFileSync(path.join(existingReport, "report.md"), "# Existing\n", "utf8");
    const duplicateReport = path.join(workspaceRoot, "keyword-reports", "B001IV3PR0_US_20260701_120000");
    fs.mkdirSync(duplicateReport, { recursive: true });
    fs.writeFileSync(path.join(duplicateReport, "report.md"), "# Duplicate\n", "utf8");

    syncWebAgentReportsToRepo({ workspaceRoot, repoRoot });

    assert.equal(
      fs.readFileSync(path.join(repoRoot, "product-research-reports", "helium_US_20260701_120000", "report.md"), "utf8"),
      "# Generated\n",
    );
    assert.equal(
      fs.readFileSync(path.join(repoRoot, "keyword-reports", "B001IV3PR0_US_20260701_120000", "report.md"), "utf8"),
      "# Existing\n",
    );
  } finally {
    fs.rmSync(workspaceRoot, { recursive: true, force: true });
    fs.rmSync(repoRoot, { recursive: true, force: true });
  }
});
