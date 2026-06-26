import { useMemo } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Link2 } from "lucide-react";
import type { EvidenceLink } from "../../api/reports";
import { provenanceLabel, provenanceTone } from "./provenance";

type MarkdownBlock =
  | {
      type: "content";
      id: string;
      content: string;
    }
  | {
      type: "section";
      id: string;
      level: number;
      title: string;
      body: MarkdownBlock[];
    };

const PRODUCT_RESEARCH_EVIDENCE_RULES: Array<[RegExp, string[]]> = [
  [/结论/, ["decision-overall-score", "decision-score-dimensions", "decision-source-products", "decision-source-voc", "decision-source-keywords", "voc-dimensions", "voc-raw-reviews", "entry-barriers", "barriers-source-products", "barriers-source-reviews", "product-matrix-source-products"]],
  [/数据口径说明/, ["scope-data-quality-notes", "scope-source-category-top100", "scope-source-filtered-products", "scope-source-category-mapping"]],
  [/关键词需求/, ["keyword-demand-summary", "keyword-source-raw", "market-source-keywords"]],
  [/市场概况/, ["market-top100-sales", "market-average-price", "market-source-products", "market-source-keywords", "scope-source-filtered-products"]],
  [/价格与规格分布/, ["price-range-distribution", "price-source-products", "product-type-distribution", "product-type-source-products", "cross-price-type-matrix", "cross-source-products"]],
  [/价格规格交叉分析/, ["cross-price-type-matrix", "cross-source-products", "price-source-products", "product-type-source-products"]],
  [/代表竞品/, ["competitor-table-summary", "competitor-source-products", "competitor-source-details", "market-source-products"]],
  [/voc差评分析/, ["voc-dimensions", "voc-raw-reviews"]],
  [/进入壁垒/, ["entry-barriers", "barriers-source-products", "barriers-source-reviews", "voc-raw-reviews"]],
  [/五维评分/, ["decision-overall-score", "decision-score-dimensions", "decision-source-products", "decision-source-voc", "decision-source-keywords", "voc-dimensions", "voc-raw-reviews", "entry-barriers", "barriers-source-products", "barriers-source-reviews"]],
  [/产品矩阵建议/, ["product-matrix-recommendations", "product-matrix-source-products", "product-matrix-source-reviews", "decision-source-products", "decision-source-voc", "barriers-source-products", "barriers-source-reviews"]],
  [/最终建议/, ["decision-overall-score", "decision-score-dimensions", "decision-source-products", "decision-source-voc", "decision-source-keywords", "entry-barriers", "barriers-source-products", "barriers-source-reviews", "product-matrix-source-products", "product-matrix-source-reviews"]],
];

const CATEGORY_SELECTION_EVIDENCE_RULES: Array<[RegExp, string[]]> = [
  [/执行摘要/, ["category-total-score", "category-score-dimensions", "category-entry-barrier", "category-top100-products", "category-monthly-revenue", "category-competition-concentration", "category-low-review-share"]],
  [/市场概况/, ["category-top100-products", "category-monthly-revenue", "category-competition-concentration", "category-amazon-owned-share", "category-low-review-share"]],
  [/品牌分析/, ["category-top100-products", "category-monthly-revenue", "category-competition-concentration", "category-recommendation-source-products"]],
  [/top10热销产品/, ["category-top100-products", "category-monthly-revenue", "category-recommendation-source-products"]],
  [/选品建议/, ["category-total-score", "category-score-dimensions", "category-entry-barrier", "category-recommendation-source-products", "category-risk-source-stats", "category-low-review-share", "category-amazon-owned-share"]],
  [/风险提示/, ["category-entry-barrier", "category-risk-source-stats", "category-competition-concentration", "category-low-review-share", "category-amazon-owned-share"]],
];

function parseHeading(line: string): { level: number; title: string } | null {
  const match = line.match(/^(#{1,6})\s+(.*)$/);
  if (!match) return null;
  return { level: match[1].length, title: match[2].trim() };
}

function parseMarkdownBlocks(lines: string[], startIndex = 0, parentLevel = 0, path: number[] = []): { blocks: MarkdownBlock[]; nextIndex: number } {
  const blocks: MarkdownBlock[] = [];
  const textBuffer: string[] = [];
  let index = startIndex;
  let sectionIndex = 0;
  let contentIndex = 0;

  function flushText() {
    const contentBlocks = splitMarkdownContentBlocks(textBuffer.join("\n"));
    for (const content of contentBlocks) {
      blocks.push({ type: "content", id: `content-${[...path, contentIndex].join("-") || "root"}`, content });
      contentIndex += 1;
    }
    textBuffer.length = 0;
  }

  while (index < lines.length) {
    const heading = parseHeading(lines[index]);
    if (!heading) {
      textBuffer.push(lines[index]);
      index += 1;
      continue;
    }

    if (heading.level <= parentLevel) {
      break;
    }

    flushText();
    const currentPath = [...path, sectionIndex];
    sectionIndex += 1;
    index += 1;
    const nested = parseMarkdownBlocks(lines, index, heading.level, currentPath);
    blocks.push({
      type: "section",
      id: `section-${currentPath.join("-") || "root"}`,
      level: heading.level,
      title: heading.title,
      body: nested.blocks,
    });
    index = nested.nextIndex;
  }

  flushText();
  return { blocks, nextIndex: index };
}

function splitMarkdownContentBlocks(markdown: string): string[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: string[] = [];
  const buffer: string[] = [];

  function flush() {
    const content = buffer.join("\n").trim();
    if (content) blocks.push(content);
    buffer.length = 0;
  }

  for (const line of lines) {
    if (line.trim() === "") {
      flush();
      continue;
    }
    buffer.push(line);
  }

  flush();
  return blocks;
}

function normalizeSectionTitle(value: string): string {
  return value
    .replace(/^\s*#{1,6}\s*/, "")
    .replace(/^\s*[一二三四五六七八九十\d]+[、.)．\s]*/u, "")
    .replace(/^\s*\d+(?:\.\d+)*\s*/u, "")
    .replace(/[^\w\u4e00-\u9fff]+/gu, "")
    .toLowerCase();
}

function rankEvidenceKind(kind: EvidenceLink["claimKind"]): number {
  if (kind === "source_data") return 0;
  if (kind === "computed_metric") return 1;
  return 2;
}

function evidenceRulesForReportKind(reportKind: string | null): Array<[RegExp, string[]]> {
  if (reportKind === "category-selection") return CATEGORY_SELECTION_EVIDENCE_RULES;
  if (reportKind === "product-research") return PRODUCT_RESEARCH_EVIDENCE_RULES;
  return [];
}

function fallbackClaimIdsForTitle(title: string): string[] {
  if (title.includes("评分")) {
    return ["decision-overall-score", "decision-score-dimensions", "decision-source-products", "decision-source-voc", "decision-source-keywords", "category-total-score", "category-score-dimensions", "category-entry-barrier"];
  }
  if (title.includes("口径")) {
    return ["scope-data-quality-notes", "scope-source-category-top100", "scope-source-filtered-products", "scope-source-category-mapping"];
  }
  if (title.includes("关键词")) {
    return ["keyword-demand-summary", "keyword-source-raw", "market-source-keywords", "decision-source-keywords"];
  }
  if (title.includes("市场")) {
    return ["market-top100-sales", "market-average-price", "market-source-products", "market-source-keywords", "scope-source-filtered-products", "category-top100-products", "category-monthly-revenue", "category-competition-concentration", "category-amazon-owned-share", "category-low-review-share"];
  }
  if (title.includes("竞品")) {
    return ["competitor-table-summary", "competitor-source-products", "competitor-source-details", "market-source-products"];
  }
  if (title.includes("voc")) return ["voc-dimensions", "voc-raw-reviews"];
  if (title.includes("壁垒")) return ["entry-barriers", "barriers-source-products", "barriers-source-reviews", "category-entry-barrier"];
  if (title.includes("结论") || title.includes("建议") || title.includes("决策")) {
    return ["decision-overall-score", "decision-score-dimensions", "decision-source-products", "decision-source-voc", "decision-source-keywords", "entry-barriers", "barriers-source-products", "barriers-source-reviews", "voc-dimensions", "voc-raw-reviews", "product-matrix-recommendations", "product-matrix-source-products", "product-matrix-source-reviews", "category-total-score", "category-score-dimensions", "category-entry-barrier", "category-recommendation-source-products", "category-risk-source-stats", "category-low-review-share", "category-amazon-owned-share"];
  }
  if (title.includes("风险")) {
    return ["category-entry-barrier", "category-risk-source-stats", "category-competition-concentration", "category-low-review-share", "category-amazon-owned-share"];
  }
  return [];
}

function sectionEvidenceFor(reportKind: string | null, title: string, evidence: EvidenceLink[]): EvidenceLink[] {
  const normalized = normalizeSectionTitle(title);
  const rules = evidenceRulesForReportKind(reportKind);
  const matchedClaimIds = new Set<string>();

  for (const [pattern, claimIds] of rules) {
    if (pattern.test(normalized)) {
      for (const claimId of claimIds) matchedClaimIds.add(claimId);
    }
  }

  for (const claimId of fallbackClaimIdsForTitle(normalized)) {
    matchedClaimIds.add(claimId);
  }

  const items = evidence.filter((item) => matchedClaimIds.has(item.claimId));
  return items.sort((a, b) => {
    const rankDiff = rankEvidenceKind(a.claimKind) - rankEvidenceKind(b.claimKind);
    if (rankDiff !== 0) return rankDiff;
    return a.claimText.localeCompare(b.claimText, "zh-Hans-CN");
  });
}

function normalizedText(value: string): string {
  return value
    .replace(/\s+/g, "")
    .replace(/[,，$`*_]/g, "")
    .toLowerCase();
}

function includesAny(text: string, terms: string[]): boolean {
  return terms.some((term) => text.includes(normalizedText(term)));
}

function pushClaimId(target: Set<string>, claimId: string, evidenceByClaimId: Map<string, EvidenceLink>) {
  if (evidenceByClaimId.has(claimId)) target.add(claimId);
}

function contentEvidenceFor({
  reportKind,
  titleTrail,
  content,
  contentIndex,
  evidence,
}: {
  reportKind: string | null;
  titleTrail: string[];
  content: string;
  contentIndex: number;
  evidence: EvidenceLink[];
}): EvidenceLink[] {
  const text = normalizedText(`${titleTrail.join(" ")} ${content}`);
  const contentText = normalizedText(content);
  const sectionTitle = normalizeSectionTitle(titleTrail[titleTrail.length - 1] || "");
  const claimIds = new Set<string>();
  const evidenceByClaimId = new Map(evidence.map((item) => [item.claimId, item]));

  for (const item of evidence) {
    const claimText = normalizedText(item.claimText);
    const quote = item.quote ? normalizedText(item.quote) : "";
    if ((claimText && contentText.includes(claimText)) || (quote && contentText.includes(quote))) {
      claimIds.add(item.claimId);
    }
  }

  if (reportKind === "product-research") {
    if (includesAny(text, ["数据口径", "原始Top100", "搜索意图", "污染", "有效样本", "筛出", "类目映射", "Balloons大类"])) {
      pushClaimId(claimIds, "scope-data-quality-notes", evidenceByClaimId);
      pushClaimId(claimIds, "scope-source-category-top100", evidenceByClaimId);
      pushClaimId(claimIds, "scope-source-filtered-products", evidenceByClaimId);
      pushClaimId(claimIds, "scope-source-category-mapping", evidenceByClaimId);
    }
    if (includesAny(text, ["暂缓观望", "4.98", "决策", "最终建议", "不建议新手", "小批量测试"])) {
      pushClaimId(claimIds, "decision-overall-score", evidenceByClaimId);
      pushClaimId(claimIds, "decision-source-products", evidenceByClaimId);
      pushClaimId(claimIds, "decision-source-voc", evidenceByClaimId);
      pushClaimId(claimIds, "decision-source-keywords", evidenceByClaimId);
    }
    if (includesAny(text, ["五维评分", "评分", "权重", "市场需求", "竞争格局", "风险可控性"])) {
      pushClaimId(claimIds, "decision-score-dimensions", evidenceByClaimId);
      pushClaimId(claimIds, "decision-source-products", evidenceByClaimId);
      pushClaimId(claimIds, "decision-source-voc", evidenceByClaimId);
      pushClaimId(claimIds, "decision-source-keywords", evidenceByClaimId);
    }
    if (includesAny(text, ["11505", "11.5", "月销量", "有效氦气罐样本", "样本月销量", "Top100"])) {
      pushClaimId(claimIds, "market-top100-sales", evidenceByClaimId);
      pushClaimId(claimIds, "market-source-products", evidenceByClaimId);
      pushClaimId(claimIds, "scope-source-filtered-products", evidenceByClaimId);
    }
    if (includesAny(text, ["64.88", "均价", "平均价格", "中位价格", "加权均价"])) {
      pushClaimId(claimIds, "market-average-price", evidenceByClaimId);
      pushClaimId(claimIds, "market-source-products", evidenceByClaimId);
    }
    if (includesAny(text, ["关键词", "月搜", "搜索量", "CPC", "竞品数量", "否词", "balloonpump", "waterballoons", "garland"])) {
      pushClaimId(claimIds, "keyword-demand-summary", evidenceByClaimId);
      pushClaimId(claimIds, "keyword-source-raw", evidenceByClaimId);
      pushClaimId(claimIds, "market-source-keywords", evidenceByClaimId);
      pushClaimId(claimIds, "decision-source-keywords", evidenceByClaimId);
    }
    if (includesAny(text, ["代表竞品", "ASIN", "品牌", "评论", "星级", "市场份额", "B0", "B000000001"])) {
      pushClaimId(claimIds, "competitor-table-summary", evidenceByClaimId);
      pushClaimId(claimIds, "competitor-source-products", evidenceByClaimId);
      pushClaimId(claimIds, "competitor-source-details", evidenceByClaimId);
    }
    if (includesAny(text, ["价格带", "规格类型", "交叉分析", "$30-45", "$45-65", "$85-110", "小罐", "中罐", "大罐"])) {
      pushClaimId(claimIds, "price-range-distribution", evidenceByClaimId);
      pushClaimId(claimIds, "price-source-products", evidenceByClaimId);
      pushClaimId(claimIds, "product-type-distribution", evidenceByClaimId);
      pushClaimId(claimIds, "product-type-source-products", evidenceByClaimId);
      pushClaimId(claimIds, "cross-price-type-matrix", evidenceByClaimId);
      pushClaimId(claimIds, "cross-source-products", evidenceByClaimId);
    }
    if (includesAny(text, ["VOC", "差评", "痛点维度", "容量虚标", "浮空时间", "阀门", "喷嘴", "售后", "退货风险"])) {
      pushClaimId(claimIds, "voc-dimensions", evidenceByClaimId);
      pushClaimId(claimIds, "voc-raw-reviews", evidenceByClaimId);
    }
    if (includesAny(text, ["壁垒", "FBM", "压缩气体", "合规", "危险品", "物流", "退货损耗", "关键词流量污染"])) {
      pushClaimId(claimIds, "entry-barriers", evidenceByClaimId);
      pushClaimId(claimIds, "barriers-source-products", evidenceByClaimId);
      pushClaimId(claimIds, "barriers-source-reviews", evidenceByClaimId);
    }
    if (includesAny(text, ["产品矩阵", "Tier1", "Tier2", "Tier3", "13L", "22L", "保守承诺", "配件", "保护液", "目标定价"])) {
      pushClaimId(claimIds, "product-matrix-recommendations", evidenceByClaimId);
      pushClaimId(claimIds, "product-matrix-source-products", evidenceByClaimId);
      pushClaimId(claimIds, "product-matrix-source-reviews", evidenceByClaimId);
      pushClaimId(claimIds, "decision-source-products", evidenceByClaimId);
      pushClaimId(claimIds, "decision-source-voc", evidenceByClaimId);
    }
  }

  if (reportKind === "category-selection") {
    if (includesAny(text, ["62/100", "总分", "评级", "谨慎进入", "执行摘要", "选品建议"])) {
      pushClaimId(claimIds, "category-total-score", evidenceByClaimId);
      pushClaimId(claimIds, "category-recommendation-source-products", evidenceByClaimId);
      pushClaimId(claimIds, "category-risk-source-stats", evidenceByClaimId);
    }
    if (includesAny(text, ["评估维度", "市场规模", "增长潜力", "竞争烈度", "利润空间", "得分"])) {
      pushClaimId(claimIds, "category-score-dimensions", evidenceByClaimId);
      pushClaimId(claimIds, "category-top100-products", evidenceByClaimId);
      pushClaimId(claimIds, "category-monthly-revenue", evidenceByClaimId);
    }
    if (includesAny(text, ["进入壁垒", "风险提示", "评论门槛"])) {
      pushClaimId(claimIds, "category-entry-barrier", evidenceByClaimId);
      pushClaimId(claimIds, "category-risk-source-stats", evidenceByClaimId);
      pushClaimId(claimIds, "category-competition-concentration", evidenceByClaimId);
      pushClaimId(claimIds, "category-low-review-share", evidenceByClaimId);
      pushClaimId(claimIds, "category-amazon-owned-share", evidenceByClaimId);
    }
    if (includesAny(text, ["Top100", "Top10", "分析产品数量", "产品数量", "热销产品", "品牌分析"])) {
      pushClaimId(claimIds, "category-top100-products", evidenceByClaimId);
      pushClaimId(claimIds, "category-recommendation-source-products", evidenceByClaimId);
    }
    if (includesAny(text, ["月销额", "7936758", "7,936,758", "市场规模"])) {
      pushClaimId(claimIds, "category-monthly-revenue", evidenceByClaimId);
    }
    if (includesAny(text, ["CR3", "前三品牌", "头部品牌", "集中度", "43.81"])) {
      pushClaimId(claimIds, "category-competition-concentration", evidenceByClaimId);
      pushClaimId(claimIds, "category-risk-source-stats", evidenceByClaimId);
    }
    if (includesAny(text, ["低评论", "新品机会", "评论数<100", "0.0", "300以下"])) {
      pushClaimId(claimIds, "category-low-review-share", evidenceByClaimId);
      pushClaimId(claimIds, "category-risk-source-stats", evidenceByClaimId);
    }
    if (includesAny(text, ["Amazon自营", "自营占比", "第三方卖家"])) {
      pushClaimId(claimIds, "category-amazon-owned-share", evidenceByClaimId);
      pushClaimId(claimIds, "category-risk-source-stats", evidenceByClaimId);
    }
  }

  if (claimIds.size === 0 && contentIndex === 0) {
    for (const item of sectionEvidenceFor(reportKind, sectionTitle, evidence).slice(0, 3)) {
      claimIds.add(item.claimId);
    }
  }

  return evidence
    .filter((item) => claimIds.has(item.claimId))
    .sort((a, b) => {
      const rankDiff = rankEvidenceKind(a.claimKind) - rankEvidenceKind(b.claimKind);
      if (rankDiff !== 0) return rankDiff;
      return a.claimText.localeCompare(b.claimText, "zh-Hans-CN");
  });
}

export function evidenceForReportContent({
  reportKind,
  titleTrail,
  content,
  contentIndex = 0,
  evidence,
}: {
  reportKind: string | null;
  titleTrail: string[];
  content: string;
  contentIndex?: number;
  evidence: EvidenceLink[];
}): EvidenceLink[] {
  return contentEvidenceFor({ reportKind, titleTrail, content, contentIndex, evidence });
}

function EvidenceChips({
  evidence,
  onOpenSource,
}: {
  evidence: EvidenceLink[];
  onOpenSource?: (path: string, jsonPath: string | null) => void;
}) {
  if (evidence.length === 0) return null;
  const [primaryEvidence, ...secondaryEvidence] = evidence;

  return (
    <div className="report-block-evidence" aria-label="本段出处">
      <button
        type="button"
        className="report-evidence-trigger"
        data-claim-id={primaryEvidence.claimId}
        data-claim-kind={primaryEvidence.claimKind}
        title={`${primaryEvidence.claimText}${primaryEvidence.jsonPath ? ` · ${primaryEvidence.jsonPath}` : ""}`}
        aria-label={`查看出处：${primaryEvidence.claimText}`}
        onClick={() => onOpenSource?.(primaryEvidence.sourceFilePath, primaryEvidence.jsonPath)}
      >
        <Link2 size={13} aria-hidden="true" />
        <span>出处</span>
        <strong>{evidence.length}</strong>
      </button>
      <div className="report-evidence-popover" role="list" aria-label="本段出处明细">
        {[primaryEvidence, ...secondaryEvidence].map((item) => (
        <button
          key={item.id}
          type="button"
          className="report-evidence-chip"
          data-claim-id={item.claimId}
          data-claim-kind={item.claimKind}
          title={`${item.claimText}${item.jsonPath ? ` · ${item.jsonPath}` : ""}`}
          aria-label={`查看证据：${item.claimText}`}
          onClick={() => onOpenSource?.(item.sourceFilePath, item.jsonPath)}
        >
          <Link2 size={14} aria-hidden="true" />
          <span className="report-evidence-chip-body">
            <span className={`provenance-badge ${provenanceTone(item.claimKind)}`}>{provenanceLabel(item.claimKind)}</span>
            <strong>{item.claimText}</strong>
            <small>{item.sourceFilePath}{item.jsonPath ? ` · ${item.jsonPath}` : ""}</small>
          </span>
        </button>
        ))}
      </div>
    </div>
  );
}

function MarkdownBlockView({
  block,
  reportKind,
  evidence,
  onOpenSource,
  titleTrail = [],
  contentIndex = 0,
}: {
  block: MarkdownBlock;
  reportKind: string | null;
  evidence: EvidenceLink[];
  onOpenSource?: (path: string, jsonPath: string | null) => void;
  titleTrail?: string[];
  contentIndex?: number;
}) {
  if (block.type === "content") {
    const blockEvidence = contentEvidenceFor({ reportKind, titleTrail, content: block.content, contentIndex, evidence });
    return (
      <div
        className={`report-evidence-row ${blockEvidence.length > 0 ? "has-evidence" : "no-evidence"}`}
        data-block-type="content"
        data-evidence-count={blockEvidence.length}
        data-evidence-ids={blockEvidence.map((item) => item.claimId).join(" ")}
      >
        <div className="report-markdown-block">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{block.content}</ReactMarkdown>
        </div>
        <EvidenceChips evidence={blockEvidence} onOpenSource={onOpenSource} />
      </div>
    );
  }

  const HeadingTag = `h${Math.min(block.level, 6)}` as keyof JSX.IntrinsicElements;
  const nextTitleTrail = [...titleTrail, block.title];
  let nestedContentIndex = 0;

  return (
    <section className={`report-section report-section-level-${block.level}`} data-section-id={block.id} data-section-title={block.title} data-section-key={normalizeSectionTitle(block.title)}>
      <header className="report-section-head">
        <HeadingTag className="report-section-heading">{block.title}</HeadingTag>
      </header>
      <div className="report-section-body">
        {block.body.map((child, index) => {
          const currentContentIndex = child.type === "content" ? nestedContentIndex : 0;
          if (child.type === "content") nestedContentIndex += 1;
          return (
            <MarkdownBlockView
              key={`${block.id}-${index}`}
              block={child}
              reportKind={reportKind}
              evidence={evidence}
              onOpenSource={onOpenSource}
              titleTrail={nextTitleTrail}
              contentIndex={currentContentIndex}
            />
          );
        })}
      </div>
    </section>
  );
}

export function ReportMarkdownViewer({
  content,
  reportKind,
  evidence,
  onOpenSource,
}: {
  content: string;
  reportKind: string | null;
  evidence: EvidenceLink[];
  onOpenSource?: (path: string, jsonPath: string | null) => void;
}) {
  const blocks = useMemo(() => parseMarkdownBlocks(content.replace(/\r\n/g, "\n").split("\n")).blocks, [content]);

  return (
    <article className="markdown-body report-markdown">
      {blocks.length === 0 ? (
        <p className="report-markdown-empty">加载中...</p>
      ) : (
        blocks.map((block, index) => (
          <MarkdownBlockView
            key={`block-${index}`}
            block={block}
            reportKind={reportKind}
            evidence={evidence}
            onOpenSource={onOpenSource}
          />
        ))
      )}
    </article>
  );
}
