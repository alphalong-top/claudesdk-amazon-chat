export interface WorkflowCommand {
  id: "product-research" | "category-selection" | "keyword-research" | "review-analysis" | "amazon-analyse";
  command: string;
  title: string;
  summary: string;
  parameters: string;
  output: string;
  template: string;
  keywords: string[];
}

export const workflowCommands: WorkflowCommand[] = [
  {
    id: "product-research",
    command: "/product-research",
    title: "产品深度调研",
    summary: "围绕一个关键词做选品机会、竞品 VOC、壁垒和进入建议。",
    parameters: "关键词、站点",
    output: "Markdown 报告、Dashboard、源数据和证据链",
    template: '/product-research "请输入关键词" US',
    keywords: ["产品", "选品", "VOC", "壁垒", "决策", "关键词"],
  },
  {
    id: "category-selection",
    command: "/category-selection",
    title: "品类选品",
    summary: "从类目或品类词出发，按五维模型筛选市场机会。",
    parameters: "品类词或 nodeId、站点、分析数量",
    output: "类目机会评分、竞争强度、风险提示",
    template: "/category-selection 请输入品类词 US --limit 50",
    keywords: ["品类", "类目", "node", "机会", "评分"],
  },
  {
    id: "keyword-research",
    command: "/keyword-research",
    title: "关键词调研",
    summary: "基于 ASIN 扩展关键词并按品牌、材质、场景、属性等维度分类。",
    parameters: "ASIN、站点",
    output: "关键词报告、CSV 词库、HTML 看板",
    template: "/keyword-research 请输入ASIN US",
    keywords: ["关键词", "词库", "搜索词", "分类", "ASIN"],
  },
  {
    id: "review-analysis",
    command: "/review-analysis",
    title: "评论分析",
    summary: "分析商品评论中的痛点、退货原因、改进机会和客服回复方向。",
    parameters: "ASIN、站点",
    output: "评论洞察、痛点聚类、改进建议",
    template: "/review-analysis 请输入ASIN US",
    keywords: ["评论", "差评", "痛点", "退货", "客服", "ASIN"],
  },
  {
    id: "amazon-analyse",
    command: "/amazon-analyse",
    title: "竞品分析",
    summary: "对指定 ASIN 做 Listing 文案、产品表现、评论洞察和市场动态分析。",
    parameters: "ASIN、站点",
    output: "竞品分析 Markdown 报告",
    template: "/amazon-analyse 请输入ASIN US",
    keywords: ["竞品", "listing", "文案", "市场", "ASIN"],
  },
];

export function filterWorkflowCommands(input: string): WorkflowCommand[] {
  const normalized = input.trim().toLowerCase();
  if (!normalized.startsWith("/")) return [];
  const query = normalized.slice(1);
  return workflowCommands.filter((item) => {
    const haystack = [
      item.command.slice(1),
      item.title,
      item.parameters,
      item.output,
      ...item.keywords,
    ].join(" ").toLowerCase();
    return haystack.includes(query);
  });
}

export function commandMenuOpen(input: string): boolean {
  const trimmed = input.trimStart();
  return trimmed.startsWith("/") && !trimmed.includes(" ");
}
