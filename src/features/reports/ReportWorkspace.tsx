import { useEffect, useMemo, useRef, useState } from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { getArtifact, listArtifacts, readArtifactFile, refreshArtifacts, type ArtifactDetail, type ArtifactFile, type ArtifactSummary, type EvidenceLink } from "../../api/reports";
import {
  artifactFileCountLabel,
  artifactFolderName,
  artifactFolderLabel,
  artifactKindLabel,
  artifactRunDateLabel,
  artifactTitle,
  compareArtifactsByRunTime,
  evidenceStatusLabel,
  fileDisplayName,
  filePurpose,
  fileRoleSummary,
  roleCountLabel,
} from "./artifactPresentation";
import { evidenceForReportContent, ReportMarkdownViewer } from "./ReportMarkdownViewer";
import { SourceDataViewer } from "./SourceDataViewer";
import { provenanceLabel, provenanceTone } from "./provenance";

function fileUrl(path: string) {
  return `/api/artifacts/file/${encodeURIComponent(path)}`;
}

function canRenderInline(file: ArtifactFile | null) {
  return !!file && (file.mediaType.startsWith("text/") || file.mediaType === "application/json");
}

function artifactContainsPath(artifact: ArtifactSummary, publicPath: string | null): boolean {
  if (!publicPath) return false;
  if (artifact.mainPath === publicPath) return true;
  const folder = typeof artifact.metadata.folder === "string" ? artifact.metadata.folder : "";
  if (folder && (publicPath === folder || publicPath.startsWith(`${folder}/`))) return true;
  const root = artifact.rootDir.replace(/\/+$/, "");
  const titlePrefix = `${root}/${artifact.title}`;
  return publicPath.startsWith(`${titlePrefix}/`);
}

function syncReportPathToUrl(path: string) {
  const params = new URLSearchParams(window.location.search);
  if (params.get("workspace") !== "reports" && !params.get("report")) return;
  params.delete("report");
  params.set("workspace", "reports");
  params.set("open", path);
  window.history.replaceState({}, "", `/?${params.toString()}`);
}

function artifactKindClassName(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "general";
}

function dashboardDocumentHeight(document: Document): number {
  return Math.max(
    document.documentElement?.scrollHeight || 0,
    document.body?.scrollHeight || 0,
    document.documentElement?.offsetHeight || 0,
    document.body?.offsetHeight || 0,
    680,
  );
}

function injectDashboardEvidenceStyles(document: Document) {
  if (document.getElementById("amazon-chat-dashboard-evidence-style")) return;
  const style = document.createElement("style");
  style.id = "amazon-chat-dashboard-evidence-style";
  style.textContent = `
    .section-title.has-dashboard-evidence {
      position: relative;
      padding-right: 92px;
    }
    .dashboard-section-evidence {
      position: absolute;
      top: 0;
      right: 0;
      z-index: 5;
      display: inline-flex;
      flex: 0 0 auto;
    }
    .dashboard-section-evidence-trigger {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      border: 1px solid rgba(23, 108, 104, 0.24);
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.94);
      color: #176c68;
      padding: 5px 8px;
      white-space: nowrap;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
    }
    .dashboard-section-evidence-trigger strong {
      display: inline-grid;
      place-items: center;
      min-width: 18px;
      height: 18px;
      border-radius: 999px;
      background: rgba(23, 108, 104, 0.1);
      color: #176c68;
      font-size: 11px;
    }
    .dashboard-section-evidence-popover {
      position: absolute;
      top: calc(100% + 8px);
      right: 0;
      z-index: 30;
      display: none;
      width: min(420px, 72vw);
      max-height: 420px;
      overflow: auto;
      border: 1px solid #ddd8ce;
      border-radius: 8px;
      background: rgba(251, 250, 247, 0.98);
      padding: 8px;
      box-shadow: 0 18px 46px rgba(54, 50, 42, 0.16);
    }
    .dashboard-section-evidence:hover .dashboard-section-evidence-popover,
    .dashboard-section-evidence:focus-within .dashboard-section-evidence-popover {
      display: grid;
      gap: 7px;
    }
    .dashboard-section-evidence-item {
      display: grid;
      gap: 4px;
      width: 100%;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: #20211f;
      padding: 8px;
      text-align: left;
      cursor: pointer;
    }
    .dashboard-section-evidence-item:hover,
    .dashboard-section-evidence-item:focus-visible {
      background: #f1ede4;
      outline: none;
    }
    .dashboard-section-evidence-item strong {
      font-size: 12px;
      line-height: 1.35;
    }
    .dashboard-section-evidence-item small {
      color: #70736d;
      font-size: 11px;
      line-height: 1.35;
    }
    .dashboard-section-evidence-kind {
      width: fit-content;
      border-radius: 999px;
      padding: 3px 7px;
      font-size: 11px;
      font-weight: 800;
    }
    .dashboard-section-evidence-kind.source { background: rgba(23, 108, 104, 0.12); color: #176c68; }
    .dashboard-section-evidence-kind.computed { background: rgba(183, 95, 50, 0.12); color: #9a4b26; }
    .dashboard-section-evidence-kind.judgment { background: rgba(32, 33, 31, 0.1); color: #4a4b46; }
  `;
  document.head?.appendChild(style);
}

function dashboardEvidenceClass(kind: EvidenceLink["claimKind"]): string {
  const tone = provenanceTone(kind);
  if (tone === "source") return "source";
  if (tone === "computed") return "computed";
  return "judgment";
}

function removeDashboardEvidenceControls(document: Document) {
  document.querySelectorAll(".dashboard-section-evidence").forEach((node) => node.remove());
  document.querySelectorAll("[data-dashboard-evidence-ids]").forEach((node) => node.removeAttribute("data-dashboard-evidence-ids"));
  document.querySelectorAll(".has-dashboard-evidence").forEach((node) => node.classList.remove("has-dashboard-evidence"));
}

function injectDashboardEvidenceControls({
  document,
  reportKind,
  evidence,
  onOpenSource,
}: {
  document: Document;
  reportKind: string | null;
  evidence: EvidenceLink[];
  onOpenSource?: (path: string, jsonPath: string | null) => void;
}) {
  if (evidence.length === 0) return;
  injectDashboardEvidenceStyles(document);
  removeDashboardEvidenceControls(document);

  const sections = Array.from(document.querySelectorAll<HTMLElement>(".section"));
  for (const section of sections) {
    const titleElement = section.querySelector<HTMLElement>(".section-title, h2, h3");
    if (!titleElement) continue;
    const title = (titleElement.childNodes[0]?.textContent || titleElement.textContent || "").trim();
    if (!title) continue;
    const sectionEvidence = evidenceForReportContent({
      reportKind,
      titleTrail: [title],
      content: section.textContent || title,
      evidence,
    });
    if (sectionEvidence.length === 0) continue;

    section.setAttribute("data-dashboard-evidence-ids", sectionEvidence.map((item) => item.claimId).join(" "));

    const wrapper = document.createElement("span");
    wrapper.className = "dashboard-section-evidence";
    wrapper.setAttribute("data-dashboard-evidence-ids", sectionEvidence.map((item) => item.claimId).join(" "));
    wrapper.setAttribute("aria-label", "本看板区块出处");
    titleElement.classList.add("has-dashboard-evidence");

    const trigger = document.createElement("button");
    trigger.type = "button";
    trigger.className = "dashboard-section-evidence-trigger";
    trigger.setAttribute("data-claim-id", sectionEvidence[0].claimId);
    trigger.setAttribute("aria-label", `查看出处：${sectionEvidence[0].claimText}`);
    trigger.innerHTML = `<span>出处</span><strong>${sectionEvidence.length}</strong>`;
    trigger.addEventListener("click", () => onOpenSource?.(sectionEvidence[0].sourceFilePath, sectionEvidence[0].jsonPath));
    wrapper.appendChild(trigger);

    const popover = document.createElement("span");
    popover.className = "dashboard-section-evidence-popover";
    popover.setAttribute("role", "list");
    popover.setAttribute("aria-label", "本看板区块出处明细");

    for (const item of sectionEvidence) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "dashboard-section-evidence-item";
      button.setAttribute("data-claim-id", item.claimId);
      button.setAttribute("data-claim-kind", item.claimKind);
      button.setAttribute("aria-label", `查看证据：${item.claimText}`);
      button.addEventListener("click", () => onOpenSource?.(item.sourceFilePath, item.jsonPath));

      const kind = document.createElement("span");
      kind.className = `dashboard-section-evidence-kind ${dashboardEvidenceClass(item.claimKind)}`;
      kind.textContent = provenanceLabel(item.claimKind);
      button.appendChild(kind);

      const text = document.createElement("strong");
      text.textContent = item.claimText;
      button.appendChild(text);

      const source = document.createElement("small");
      source.textContent = `${item.sourceFilePath}${item.jsonPath ? ` · ${item.jsonPath}` : ""}`;
      button.appendChild(source);

      popover.appendChild(button);
    }

    wrapper.appendChild(popover);
    titleElement.appendChild(wrapper);
  }
}

function DashboardReader({
  file,
  reportKind,
  evidence,
  onOpenSource,
}: {
  file: ArtifactFile;
  reportKind: string | null;
  evidence: EvidenceLink[];
  onOpenSource?: (path: string, jsonPath: string | null) => void;
}) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  function enhanceDashboard() {
    const frame = frameRef.current;
    if (!frame) return;
    try {
      const document = frame.contentDocument;
      if (!document) return;
      injectDashboardEvidenceControls({ document, reportKind, evidence, onOpenSource });
      frame.style.height = `${dashboardDocumentHeight(document)}px`;
    } catch {
      // Cross-origin or not-yet-ready iframes cannot be enhanced; keep the raw dashboard visible.
    }
  }

  return (
    <div className="dashboard-reader">
      <iframe
        ref={frameRef}
        className="dashboard-frame"
        title={file.path}
        src={fileUrl(file.path)}
        scrolling="no"
        onLoad={() => {
          enhanceDashboard();
          window.setTimeout(enhanceDashboard, 50);
          window.setTimeout(enhanceDashboard, 250);
          window.setTimeout(enhanceDashboard, 1000);
        }}
      />
    </div>
  );
}

export function ReportWorkspace({
  initialOpenPath: initialOpenPathProp,
  onClose,
}: {
  initialOpenPath?: string | null;
  onClose?: () => void;
}) {
  const initialOpenPath = useMemo(
    () => initialOpenPathProp ?? new URLSearchParams(window.location.search).get("open"),
    [initialOpenPathProp],
  );
  const [artifacts, setArtifacts] = useState<ArtifactSummary[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ArtifactDetail | null>(null);
  const [activeFile, setActiveFile] = useState<ArtifactFile | null>(null);
  const [content, setContent] = useState("");
  const [jsonPath, setJsonPath] = useState<string | null>(null);
  const [sourcePreviewFile, setSourcePreviewFile] = useState<ArtifactFile | null>(null);
  const [sourcePreviewContent, setSourcePreviewContent] = useState("");
  const [sourcePreviewJsonPath, setSourcePreviewJsonPath] = useState<string | null>(null);
  const [artifactSearch, setArtifactSearch] = useState("");
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const sortedArtifacts = useMemo(() => [...artifacts].sort(compareArtifactsByRunTime), [artifacts]);
  const filteredArtifacts = useMemo(() => {
    const query = artifactSearch.trim().toLowerCase();
    if (!query) return sortedArtifacts;
    return sortedArtifacts.filter((artifact) => {
      const haystack = [
        artifactTitle(artifact),
        artifactKindLabel(artifact),
        artifactFolderName(artifact),
        artifactFolderLabel(artifact),
        artifact.mainPath,
        artifact.reportKind || "",
      ].join(" ").toLowerCase();
      return haystack.includes(query);
    });
  }, [artifactSearch, sortedArtifacts]);
  const artifactGroups = useMemo(() => {
    const groups: Array<{ key: string; label: string; items: ArtifactSummary[] }> = [];
    const indexByKey = new Map<string, number>();
    for (const artifact of filteredArtifacts) {
      const key = artifact.reportKind || artifact.rootDir || artifact.type;
      const label = artifactKindLabel(artifact);
      const existingIndex = indexByKey.get(key);
      if (existingIndex === undefined) {
        indexByKey.set(key, groups.length);
        groups.push({ key, label, items: [artifact] });
      } else {
        groups[existingIndex].items.push(artifact);
      }
    }
    return groups;
  }, [filteredArtifacts]);
  const activeGroupKey = useMemo(() => {
    const activeArtifact = artifacts.find((artifact) => artifact.id === activeId);
    return activeArtifact ? activeArtifact.reportKind || activeArtifact.rootDir || activeArtifact.type : null;
  }, [activeId, artifacts]);

  function replaceArtifacts(items: ArtifactSummary[]) {
    setArtifacts(items);
    return [...items].sort(compareArtifactsByRunTime);
  }

  function handleRefreshArtifacts() {
    refreshArtifacts().then(replaceArtifacts).catch(() => undefined);
  }

  function toggleArtifactGroup(key: string) {
    setCollapsedGroups((current) => ({ ...current, [key]: !current[key] }));
  }

  useEffect(() => {
    listArtifacts().then((items) => {
      const ordered = replaceArtifacts(items);
      if (!activeId) {
        const matched = initialOpenPath ? ordered.find((item) => artifactContainsPath(item, initialOpenPath)) : null;
        setActiveId((matched || ordered[0])?.id || null);
      }
    }).catch(() => undefined);
  }, [activeId, initialOpenPath]);

  useEffect(() => {
    if (!activeId) return;
    setDetail(null);
    setActiveFile(null);
    setContent("");
    setJsonPath(null);
    setSourcePreviewFile(null);
    setSourcePreviewContent("");
    setSourcePreviewJsonPath(null);
    getArtifact(activeId).then((next) => {
      setDetail(next);
      const requested = initialOpenPath ? next.files.find((file) => file.path === initialOpenPath) : null;
      const main = requested || next.files.find((file) => file.path === next.artifact.mainPath) || next.files[0] || null;
      setActiveFile(main);
      setJsonPath(null);
      setSourcePreviewFile(null);
      setSourcePreviewContent("");
      setSourcePreviewJsonPath(null);
    }).catch(() => undefined);
  }, [activeId, initialOpenPath]);

  useEffect(() => {
    if (!artifactSearch.trim()) return;
    if (activeId && filteredArtifacts.some((artifact) => artifact.id === activeId)) return;
    setActiveId(filteredArtifacts[0]?.id || null);
  }, [activeId, artifactSearch, filteredArtifacts]);

  useEffect(() => {
    if (!activeGroupKey) return;
    setCollapsedGroups((current) => {
      if (!current[activeGroupKey]) return current;
      return { ...current, [activeGroupKey]: false };
    });
  }, [activeGroupKey]);

  useEffect(() => {
    if (!activeFile || !canRenderInline(activeFile)) {
      setContent("");
      return;
    }
    readArtifactFile(activeFile.path).then(setContent).catch((error) => setContent(String(error)));
  }, [activeFile]);

  useEffect(() => {
    if (!sourcePreviewFile || !canRenderInline(sourcePreviewFile)) {
      setSourcePreviewContent("");
      return;
    }
    readArtifactFile(sourcePreviewFile.path).then(setSourcePreviewContent).catch((error) => setSourcePreviewContent(String(error)));
  }, [sourcePreviewFile]);

  const dataFiles = useMemo(() => detail?.files.filter((file) => file.role === "data" || file.role === "raw" || file.role === "evidence") || [], [detail]);
  const mainFile = useMemo(() => detail?.files.find((file) => file.path === detail.artifact.mainPath) || detail?.files.find((file) => file.role === "main") || null, [detail]);
  const dashboardFile = useMemo(() => detail?.files.find((file) => file.role === "dashboard") || null, [detail]);
  const primaryFiles = useMemo(() => [mainFile, dashboardFile].filter((file): file is ArtifactFile => !!file), [mainFile, dashboardFile]);
  const roleCounts = useMemo(() => detail ? fileRoleSummary(detail.files) : null, [detail]);
  const hasSourceFiles = dataFiles.length > 0;
  const activeArtifact = detail?.artifact || artifacts.find((artifact) => artifact.id === activeId) || null;

  function openEvidenceSource(path: string, nextJsonPath: string | null) {
    const matched = detail?.files.find((file) => file.path.endsWith(path) || file.path === path);
    if (matched) {
      setSourcePreviewFile(matched);
      setSourcePreviewJsonPath(nextJsonPath);
      if (activeFile && activeFile.mediaType !== "text/markdown" && activeFile.mediaType !== "text/html") {
        setActiveFile(matched);
        setJsonPath(nextJsonPath);
      }
    }
  }

  function openFileInReader(file: ArtifactFile) {
    setActiveFile(file);
    setJsonPath(null);
    setSourcePreviewFile(null);
    setSourcePreviewContent("");
    setSourcePreviewJsonPath(null);
  }

  function resetToMainDisplay() {
    const file = mainFile || detail?.files[0] || null;
    if (file) openFileInReader(file);
  }

  useEffect(() => {
    if (!activeFile) return;
    syncReportPathToUrl(activeFile.path);
  }, [activeFile]);

  return (
    <div className="report-workspace-page">
      <header className="report-workspace-topbar">
        {onClose ? (
          <button type="button" className="primary-button report-back-button" onClick={onClose}>返回聊天</button>
        ) : (
          <a className="primary-button report-back-button" href="/">返回聊天</a>
        )}
        <div>
          <p>Report Workbench</p>
          <h2>报告工作台</h2>
        </div>
        <div className="report-workspace-context">
          {activeArtifact ? <span title={artifactTitle(activeArtifact)}>{artifactTitle(activeArtifact)}</span> : <span>暂无产物</span>}
        </div>
      </header>
      <aside className="artifact-list-panel">
        <div className="section-heading">
          <span>调研产物包</span>
          <div className="section-actions">
            <button type="button" onClick={handleRefreshArtifacts}>刷新</button>
          </div>
        </div>
        <label className="artifact-search">
          <span>搜索报告</span>
          <input
            className="artifact-search-input"
            type="search"
            value={artifactSearch}
            onChange={(event) => setArtifactSearch(event.target.value)}
            placeholder="搜索关键词、ASIN、功能或目录"
          />
        </label>
        <p className="artifact-list-help">按功能分组，组内按运行时间从新到旧排列。</p>
        <div className="artifact-list">
          {artifactGroups.length === 0 ? (
            <p className="empty-note">没有匹配的报告。</p>
          ) : artifactGroups.map((group) => {
            const isCollapsed = !!collapsedGroups[group.key];
            return (
            <section
              key={group.key}
              className={`artifact-kind-group artifact-kind-group--${artifactKindClassName(group.key)} ${isCollapsed ? "is-collapsed" : ""}`}
              aria-label={group.label}
            >
              <button
                type="button"
                className="artifact-kind-group-heading"
                aria-expanded={!isCollapsed}
                onClick={() => toggleArtifactGroup(group.key)}
              >
                <span>{group.label}</span>
                <small>{isCollapsed ? "展开" : "折叠"} · {group.items.length} 份</small>
              </button>
              {isCollapsed ? null : (
              <div className="artifact-kind-group-list">
                {group.items.map((artifact) => (
                  <button key={artifact.id} type="button" className={`artifact-card ${artifact.id === activeId ? "active" : ""}`} title={artifactTitle(artifact)} onClick={() => setActiveId(artifact.id)}>
                    <span className="artifact-card-top">
                      <span className="artifact-kind-pill">{artifactKindLabel(artifact)}</span>
                      <span className="artifact-run-date">{artifactRunDateLabel(artifact)}</span>
                    </span>
                    <strong className="artifact-card-title" title={artifactTitle(artifact)}>{artifactTitle(artifact)}</strong>
                    <span className="artifact-card-meta" title={`${artifactFileCountLabel(artifact)} · ${artifact.mainPath}`}>{artifactFileCountLabel(artifact)}</span>
                    <small className="artifact-folder-hint" title={artifactFolderLabel(artifact)}>目录：{artifactFolderName(artifact)}</small>
                  </button>
                ))}
              </div>
              )}
            </section>
            );
          })}
        </div>
      </aside>

      <Group className="report-evidence-split" id="report-evidence-split" orientation="horizontal" defaultLayout={{ "report-reader-panel": 72, "report-evidence-panel": 28 }}>
        <Panel id="report-reader-panel" className="report-reader-panel" minSize="520px" defaultSize={72}>
          <main className="artifact-reader">
            {detail && activeFile ? (
              <>
                <header className="artifact-header">
                  <div>
                    <p title={`${artifactKindLabel(detail.artifact)} · ${artifactFolderLabel(detail.artifact)} · ${detail.artifact.mainPath}`}>{artifactKindLabel(detail.artifact)} · {artifactFolderLabel(detail.artifact)}</p>
                    <h2 title={artifactTitle(detail.artifact)}>{artifactTitle(detail.artifact)}</h2>
                    <div className="artifact-meta-row">
                      <span>{roleCounts ? roleCountLabel(roleCounts) : "加载文件中"}</span>
                      <span>{evidenceStatusLabel(detail.evidence.length, hasSourceFiles)}</span>
                      <span>{artifactRunDateLabel(detail.artifact)}</span>
                    </div>
                  </div>
                  <div className="artifact-header-actions">
                    {mainFile && activeFile?.id !== mainFile.id ? (
                      <button type="button" className="secondary-button" onClick={resetToMainDisplay}>恢复主展示</button>
                    ) : null}
                    <a className="secondary-button" href={fileUrl(activeFile.path)} target="_blank" rel="noreferrer">原始文件</a>
                  </div>
                </header>
                <section className="artifact-view-tabs" aria-label="核心产物">
                  {primaryFiles.map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      className={`artifact-view-tab ${file.id === activeFile.id ? "active" : ""}`}
                      onClick={() => openFileInReader(file)}
                    >
                      <span>{file.role === "dashboard" ? "看板" : "报告"}</span>
                      <strong>{file.role === "dashboard" ? "可视化指标" : "正文与出处"}</strong>
                    </button>
                  ))}
                </section>
                <section className="reader-surface">
                  {activeFile.mediaType === "text/markdown" ? (
                    <ReportMarkdownViewer
                      content={content}
                      reportKind={detail.artifact.reportKind}
                      evidence={detail.evidence}
                      onOpenSource={openEvidenceSource}
                    />
                  ) : activeFile.mediaType === "text/html" ? (
                    <DashboardReader
                      file={activeFile}
                      reportKind={detail.artifact.reportKind}
                      evidence={detail.evidence}
                      onOpenSource={openEvidenceSource}
                    />
                  ) : canRenderInline(activeFile) ? (
                    <SourceDataViewer
                      path={activeFile.path}
                      content={content}
                      jsonPath={jsonPath}
                      evidence={detail.evidence}
                      onOpenSource={openEvidenceSource}
                    />
                  ) : (
                    <div className="evidence-empty">此文件需要在新标签页查看。</div>
                  )}
                </section>
              </>
            ) : (
              <div className="welcome-panel"><h3>暂无报告</h3><p>运行调研后，这里会显示报告、看板、源数据和证据链。</p></div>
            )}
          </main>
        </Panel>
        <Separator className="report-resize-handle" id="report-evidence-resize-handle" aria-label="调整报告正文和证据来源宽度">
          <span aria-hidden="true" />
        </Separator>
        <Panel id="report-evidence-panel" className="report-evidence-panel" minSize="280px" defaultSize={28}>
          <aside className={`artifact-evidence-panel ${sourcePreviewFile ? "source-open" : ""}`}>
            {sourcePreviewFile ? (
              <section className="inline-source-panel">
                <div className="section-heading">
                  <span>当前证据来源</span>
                  <button type="button" onClick={() => { setSourcePreviewFile(null); setSourcePreviewContent(""); setSourcePreviewJsonPath(null); }}>关闭</button>
                </div>
                <SourceDataViewer
                  path={sourcePreviewFile.path}
                  content={sourcePreviewContent}
                  jsonPath={sourcePreviewJsonPath}
                  evidence={detail?.evidence || []}
                  onOpenSource={openEvidenceSource}
                />
              </section>
            ) : (
              <>
                <section className="evidence-empty source-landing">
                  <strong>在正文或看板旁点“出处”查看来源</strong>
                  <p>这里会显示对应段落的原始数据、脚本统计或 AI 判断依据。</p>
                </section>
                <details className="source-file-disclosure">
                  <summary>浏览源文件 <span>{dataFiles.length}</span></summary>
                  <section className="source-file-list">
                    {dataFiles.map((file) => (
                      <button key={file.id} type="button" className={activeFile?.id === file.id ? "active" : ""} title={file.path} onClick={() => openFileInReader(file)}>
                        <strong title={fileDisplayName(file)}>{fileDisplayName(file)}</strong>
                        <span title={`${filePurpose(file)} · ${file.path}`}>{filePurpose(file)}</span>
                      </button>
                    ))}
                  </section>
                </details>
              </>
            )}
          </aside>
        </Panel>
      </Group>
    </div>
  );
}
