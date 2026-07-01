const SUPPORTED_SITES = new Set(["US", "GB", "DE", "FR", "IN", "CA", "JP", "ES", "IT", "MX", "AE", "AU", "BR", "SA"]);

const WORKFLOW_USAGES = {
  "/amazon-analyse": "/amazon-analyse {ASIN} {site}",
  "/review-analysis": "/review-analysis {ASIN} {site}",
  "/keyword-research": "/keyword-research {ASIN} {site}",
  "/category-selection": "/category-selection {category-or-nodeId} {site} --limit N",
  "/product-research": '/product-research "{keyword}" {site}',
} as const;

export type WorkflowCommand = keyof typeof WORKFLOW_USAGES;

export interface ParsedWorkflowCommand {
  command: WorkflowCommand;
  args: string[];
}

export interface WorkflowCommandValidationError {
  status: 400;
  command?: string;
  usage?: string;
  error: string;
}

function tokenizeCommand(text: string): string[] {
  const tokens: string[] = [];
  const pattern = /"([^"\\]*(?:\\.[^"\\]*)*)"|'([^'\\]*(?:\\.[^'\\]*)*)'|(\S+)/g;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    tokens.push((match[1] || match[2] || match[3] || "").replace(/\\(["'])/g, "$1"));
  }

  return tokens;
}

function hasPlaceholder(value: string): boolean {
  return !value.trim() || value.includes("请输入") || value.includes("{") || value.includes("}");
}

function validAsin(value: string): boolean {
  return /^[A-Z0-9]{10}$/i.test(value) && !hasPlaceholder(value);
}

function normalizeSite(value: string | undefined): string {
  return (value || "").toUpperCase();
}

function commandError(command: WorkflowCommand, reason: string): WorkflowCommandValidationError {
  return {
    status: 400,
    command,
    usage: WORKFLOW_USAGES[command],
    error: `${reason} 正确用法：${WORKFLOW_USAGES[command]}。支持站点：${Array.from(SUPPORTED_SITES).join(", ")}。`,
  };
}

function unknownCommandError(command: string): WorkflowCommandValidationError {
  const usages = Object.values(WORKFLOW_USAGES).join("；");
  return {
    status: 400,
    command,
    error: `未知命令：${command || "/"}。可用命令：${usages}。`,
  };
}

function validateAsinCommand(command: WorkflowCommand, args: string[]): WorkflowCommandValidationError | null {
  const [asin, rawSite, ...extra] = args;
  const site = normalizeSite(rawSite);

  if (!validAsin(asin || "")) return commandError(command, "ASIN 参数不正确。");
  if (!SUPPORTED_SITES.has(site)) return commandError(command, "站点参数不正确。");
  if (extra.length > 0) return commandError(command, "参数数量不正确。");
  return null;
}

function validateProductResearch(args: string[]): WorkflowCommandValidationError | null {
  const rawSite = args[args.length - 1];
  const site = normalizeSite(rawSite);
  const keyword = args.slice(0, -1).join(" ").trim();

  if (hasPlaceholder(keyword)) return commandError("/product-research", "关键词参数不正确。");
  if (!SUPPORTED_SITES.has(site)) return commandError("/product-research", "站点参数不正确。");
  return null;
}

function validateCategorySelection(args: string[]): WorkflowCommandValidationError | null {
  const limitIndex = args.findIndex((arg) => arg === "--limit");
  let positional = args;

  if (limitIndex >= 0) {
    const limit = args[limitIndex + 1];
    if (!/^\d+$/.test(limit || "") || Number(limit) <= 0) {
      return commandError("/category-selection", "limit 参数不正确。");
    }
    if (args.length !== limitIndex + 2) {
      return commandError("/category-selection", "limit 后存在多余参数。");
    }
    positional = args.slice(0, limitIndex);
  }

  const rawSite = positional[positional.length - 1];
  const site = normalizeSite(rawSite);
  const category = positional.slice(0, -1).join(" ").trim();

  if (hasPlaceholder(category)) return commandError("/category-selection", "品类或 nodeId 参数不正确。");
  if (!SUPPORTED_SITES.has(site)) return commandError("/category-selection", "站点参数不正确。");
  return null;
}

export function parseWorkflowCommandText(text: string): ParsedWorkflowCommand | WorkflowCommandValidationError | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith("/")) return null;

  const [rawCommand, ...args] = tokenizeCommand(trimmed);
  const command = rawCommand as WorkflowCommand;

  if (!(command in WORKFLOW_USAGES)) return unknownCommandError(rawCommand);

  return { command, args };
}

export function validateWorkflowCommandText(text: string): WorkflowCommandValidationError | null {
  const parsed = parseWorkflowCommandText(text);
  if (!parsed || "status" in parsed) return parsed;

  const { command, args } = parsed;

  if (command === "/product-research") return validateProductResearch(args);
  if (command === "/category-selection") return validateCategorySelection(args);
  return validateAsinCommand(command, args);
}

export interface KeywordResearchCommand {
  command: "/keyword-research";
  asin: string;
  site: string;
}

export function parseKeywordResearchCommandText(text: string): KeywordResearchCommand | null {
  const parsed = parseWorkflowCommandText(text);
  if (!parsed || "status" in parsed || parsed.command !== "/keyword-research") return null;
  if (validateWorkflowCommandText(text)) return null;
  const [asin, rawSite] = parsed.args;
  return {
    command: "/keyword-research",
    asin: asin.toUpperCase(),
    site: normalizeSite(rawSite),
  };
}
