import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { AMAZON_CHAT_SYSTEM_PROMPT } from "./system-prompt.js";
import type { RuntimeConfig } from "../settings/runtime-config.js";

export const AMAZONCHAT_WEB_SKILLS = [
  "amazon-analyse",
  "review-analysis",
  "keyword-research",
  "category-selection",
  "product-research",
] as const;

const REPORT_ENTRYPOINTS = [
  "reports",
  "review-analysis-reports",
  "category-reports",
  "keyword-reports",
  "product-research-reports",
  "uploads",
] as const;

const EXCLUDED_DIRS = new Set([
  ".git",
  ".trellis",
  ".claude",
  ".codex",
  "__pycache__",
  "node_modules",
]);

function shouldExcludeFile(name: string): boolean {
  return (
    name.endsWith(".pyc") ||
    name.endsWith(".pyo") ||
    name.endsWith(".log") ||
    /^test_.*\.py$/i.test(name) ||
    /\.test\.[cm]?[jt]sx?$/i.test(name)
  );
}

function copyDirectory(source: string, destination: string) {
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    if (entry.isDirectory() && EXCLUDED_DIRS.has(entry.name)) continue;
    if (entry.isFile() && shouldExcludeFile(entry.name)) continue;
    const sourcePath = path.join(source, entry.name);
    const destinationPath = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      copyDirectory(sourcePath, destinationPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(sourcePath, destinationPath);
    }
  }
}

function copyDirectoryContents(source: string, destination: string) {
  if (!fs.existsSync(source)) return;
  fs.mkdirSync(destination, { recursive: true });
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const sourcePath = path.join(source, entry.name);
    const destinationPath = path.join(destination, entry.name);
    if (entry.isDirectory()) {
      copyDirectoryContents(sourcePath, destinationPath);
    } else if (entry.isFile() && !fs.existsSync(destinationPath)) {
      fs.copyFileSync(sourcePath, destinationPath);
    }
  }
}

function resetDirectory(dir: string) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

function writeWebAgentInstructions(workspaceRoot: string) {
  fs.writeFileSync(
    path.join(workspaceRoot, "AGENTS.md"),
    `# AmazonChat Web Agent Instructions

${AMAZON_CHAT_SYSTEM_PROMPT}

## Runtime Boundary

- This is a browser-facing AmazonChat business agent workspace.
- Use only the AmazonChat business workflows and skills available in this workspace.
- Do not use or mention Trellis, Superpowers planning, git status, npm scripts, repository maintenance, source-code editing, or local development task systems.
- Provider and Sorftime credentials are injected by the server process through environment variables. Never print, write, or ask for secret values.
- If a task is consultation only, answer or ask one focused clarification question. Generate reports only when the user explicitly requests execution and provides enough parameters.
- Write workflow outputs only under the report directories listed in the system prompt.
`,
    "utf8",
  );
}

function ensureReportEntrypoints(workspaceRoot: string) {
  for (const name of REPORT_ENTRYPOINTS) {
    fs.mkdirSync(path.join(workspaceRoot, name), { recursive: true });
  }
}

function copyBusinessSkills(repoRoot: string, workspaceRoot: string) {
  const destinationRoot = path.join(workspaceRoot, ".agents", "skills");
  fs.mkdirSync(destinationRoot, { recursive: true });
  for (const skill of AMAZONCHAT_WEB_SKILLS) {
    const source = path.join(repoRoot, ".agents", "skills", skill);
    if (!fs.existsSync(source)) continue;
    copyDirectory(source, path.join(destinationRoot, skill));
  }
}

export function defaultWebAgentWorkspaceRoot(repoRoot = process.cwd()): string {
  return path.join(repoRoot, ".tmp", "web-agent-workspace");
}

export function createWebAgentWorkspaceRoot(repoRoot = process.cwd()): string {
  return path.join(defaultWebAgentWorkspaceRoot(repoRoot), `session-${crypto.randomUUID()}`);
}

export function ensureWebAgentWorkspace(input: {
  repoRoot?: string;
  workspaceRoot?: string;
} = {}): string {
  const repoRoot = input.repoRoot || process.cwd();
  const workspaceRoot = input.workspaceRoot || createWebAgentWorkspaceRoot(repoRoot);
  resetDirectory(workspaceRoot);
  writeWebAgentInstructions(workspaceRoot);
  copyBusinessSkills(repoRoot, workspaceRoot);
  ensureReportEntrypoints(workspaceRoot);
  return workspaceRoot;
}

export function syncWebAgentReportsToRepo(input: {
  workspaceRoot: string | undefined;
  repoRoot?: string;
}): void {
  if (!input.workspaceRoot || !fs.existsSync(input.workspaceRoot)) return;
  const repoRoot = input.repoRoot || process.cwd();
  for (const name of REPORT_ENTRYPOINTS) {
    if (name === "uploads") continue;
    copyDirectoryContents(path.join(input.workspaceRoot, name), path.join(repoRoot, name));
  }
}

function pickEnv(source: NodeJS.ProcessEnv, key: string, target: Record<string, string>) {
  const value = source[key];
  if (typeof value === "string" && value.length > 0) target[key] = value;
}

export function buildWebAgentEnv(
  runtimeConfig: RuntimeConfig,
  sourceEnv: NodeJS.ProcessEnv = process.env,
  workspaceRoot?: string,
): Record<string, string> {
  const env: Record<string, string> = {};
  for (const key of [
    "PATH",
    "LANG",
    "LC_ALL",
    "TZ",
    "SSL_CERT_FILE",
    "SSL_CERT_DIR",
    "NODE_EXTRA_CA_CERTS",
  ]) {
    pickEnv(sourceEnv, key, env);
  }
  if (runtimeConfig.providerApiKey) {
    env.CODEX_API_KEY = runtimeConfig.providerApiKey;
    env.OPENAI_API_KEY = runtimeConfig.providerApiKey;
  }
  if (runtimeConfig.baseUrl) env.OPENAI_BASE_URL = runtimeConfig.baseUrl;
  if (runtimeConfig.sorftimeMcpKey) env.SORFTIME_MCP_KEY = runtimeConfig.sorftimeMcpKey;
  if (workspaceRoot) {
    const home = path.join(workspaceRoot, ".home");
    fs.mkdirSync(home, { recursive: true });
    env.HOME = home;
    env.CODEX_HOME = path.join(home, ".codex");
    fs.mkdirSync(env.CODEX_HOME, { recursive: true });
  } else {
    pickEnv(sourceEnv, "HOME", env);
  }
  env.AMAZONCHAT_WEB_AGENT = "1";
  return env;
}
