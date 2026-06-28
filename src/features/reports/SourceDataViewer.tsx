import { useEffect, useMemo, useState } from "react";
import type { EvidenceLink } from "../../api/reports";
import { lookupJsonPath } from "../../lib/jsonPath";
import { provenanceLabel, provenanceTone } from "./provenance";

function tryParseJson(content: string): unknown | null {
  try {
    return JSON.parse(content);
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function jsonType(value: unknown): string {
  if (Array.isArray(value)) return `数组 · ${value.length}`;
  if (value === null) return "null";
  switch (typeof value) {
    case "object":
      return "对象";
    case "string":
      return "字符串";
    case "number":
      return "数字";
    case "boolean":
      return "布尔";
    default:
      return typeof value;
  }
}

function isExpandable(value: unknown): value is Record<string, unknown> | unknown[] {
  return typeof value === "object" && value !== null;
}

function joinJsonPath(base: string, key: string | number): string {
  if (typeof key === "number") return `${base}[${key}]`;
  return base ? `${base}.${key}` : key;
}

function JsonTreeNode({
  value,
  path,
  level,
}: {
  value: unknown;
  path: string;
  level: number;
}) {
  const [open, setOpen] = useState(level < 1);
  const expandable = isExpandable(value);
  const entries = Array.isArray(value) ? value.map((item, index) => [index, item] as const) : expandable ? Object.entries(value) : [];

  if (!expandable) {
    return (
      <div className="json-leaf">
        <span className="json-path">{path}</span>
        <span className={`json-value ${typeof value}`}>{JSON.stringify(value)}</span>
      </div>
    );
  }

  return (
    <details className="json-node" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <span className="json-path">{path || "$"}</span>
        <span className="json-meta">{jsonType(value)}</span>
      </summary>
      <div className="json-children">
        {entries.length === 0 ? (
          <div className="json-leaf">
            <span className="json-value">空</span>
          </div>
        ) : (
          entries.map(([key, child]) => (
            <JsonTreeNode key={String(key)} value={child} path={joinJsonPath(path, key)} level={level + 1} />
          ))
        )}
      </div>
    </details>
  );
}

interface EvidenceClaimView {
  id: string;
  text: string;
  kind: "source_data" | "computed_metric" | "agent_judgment";
  sourceFilePath: string;
  jsonPath: string | null;
  quote: string | null;
}

function normalizeClaim(value: unknown, index: number): EvidenceClaimView | null {
  const item = asRecord(value);
  const text = String(item.text || item.claimText || "").trim();
  const sourceFilePath = String(item.sourceFilePath || item.source || "").trim();
  if (!text || !sourceFilePath) return null;
  const kind = item.kind === "source_data" || item.kind === "computed_metric" || item.kind === "agent_judgment" ? item.kind : "agent_judgment";
  return {
    id: String(item.id || item.claimId || `claim-${index + 1}`),
    text,
    kind,
    sourceFilePath,
    jsonPath: typeof item.jsonPath === "string" ? item.jsonPath : null,
    quote: typeof item.quote === "string" ? item.quote : null,
  };
}

function EvidenceSummary({
  claims,
  onOpenSource,
}: {
  claims: EvidenceClaimView[];
  onOpenSource?: (path: string, jsonPath: string | null) => void;
}) {
  if (claims.length === 0) {
    return (
      <div className="evidence-empty">
        <strong>暂无结构化证据</strong>
        <p>这通常表示该报告是在证据链规范完成前生成的。</p>
      </div>
    );
  }

  return (
    <div className="evidence-summary">
      {claims.map((item) => (
        <button
          key={item.id}
          type="button"
          className="evidence-summary-row"
          onClick={() => onOpenSource?.(item.sourceFilePath, item.jsonPath)}
        >
          <span className={`provenance-badge ${provenanceTone(item.kind)}`}>{provenanceLabel(item.kind)}</span>
          <strong>{item.text}</strong>
          <small>{item.sourceFilePath}{item.jsonPath ? ` · ${item.jsonPath}` : ""}</small>
          {item.quote ? <em>{item.quote}</em> : null}
        </button>
      ))}
    </div>
  );
}

export function SourceDataViewer({
  path,
  content,
  jsonPath,
  evidence = [],
  onOpenSource,
}: {
  path: string;
  content: string;
  jsonPath: string | null;
  evidence?: EvidenceLink[];
  onOpenSource?: (path: string, jsonPath: string | null) => void;
}) {
  const [mode, setMode] = useState<"tree" | "raw">("tree");
  const parsed = useMemo(() => tryParseJson(content), [content]);
  const selected = useMemo(() => parsed && jsonPath ? lookupJsonPath(parsed, jsonPath) : undefined, [parsed, jsonPath]);
  const isEvidenceFile = path.endsWith("evidence.json");
  const evidenceClaims = useMemo(() => {
    if (!isEvidenceFile || !parsed) return [];
    const root = asRecord(parsed);
    const claims = Array.isArray(root.claims) ? root.claims : [];
    return claims.map(normalizeClaim).filter((item): item is EvidenceClaimView => !!item);
  }, [isEvidenceFile, parsed]);
  const combinedEvidence = isEvidenceFile ? evidenceClaims : evidence.map((item) => ({
    id: item.id,
    text: item.claimText,
    kind: item.claimKind,
    sourceFilePath: item.sourceFilePath,
    jsonPath: item.jsonPath,
    quote: item.quote,
  }));

  useEffect(() => {
    setMode("tree");
  }, [path, content]);

  const rawDisplay = selected === undefined ? content : JSON.stringify(selected, null, 2);

  return (
    <section className="source-viewer">
      <div className="source-header">
        <div>
          <strong title={path.split("/").pop()}>{path.split("/").pop()}</strong>
          <span title={path}>{path}</span>
        </div>
        <div className="source-header-actions">
          {jsonPath ? <mark>{jsonPath}</mark> : null}
          {parsed ? (
            <div className="source-toggle" role="tablist" aria-label="JSON 视图切换">
              <button type="button" className={mode === "tree" ? "active" : ""} onClick={() => setMode("tree")}>结构</button>
              <button type="button" className={mode === "raw" ? "active" : ""} onClick={() => setMode("raw")}>原文</button>
            </div>
          ) : null}
        </div>
      </div>
      {isEvidenceFile ? (
        <div className="source-evidence-pane">
          <div className="source-section-title">证据摘要</div>
          <EvidenceSummary claims={combinedEvidence} onOpenSource={onOpenSource} />
        </div>
      ) : null}
      {parsed ? (
        mode === "tree" ? (
          <div className="json-tree">
            <JsonTreeNode value={parsed} path="$" level={0} />
            {selected !== undefined && jsonPath ? (
              <div className="json-focus">
                <div className="source-section-title">当前定位</div>
                <JsonTreeNode value={selected} path={jsonPath} level={0} />
              </div>
            ) : null}
          </div>
        ) : (
          <pre>{rawDisplay}</pre>
        )
      ) : (
        <pre>{content}</pre>
      )}
    </section>
  );
}
