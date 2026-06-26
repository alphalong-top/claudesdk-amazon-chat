import { useEffect, useMemo, useState } from "react";
import { Group, Panel, Separator } from "react-resizable-panels";
import { getArtifact, listArtifacts, readArtifactFile, type ArtifactDetail, type ArtifactFile, type ArtifactSummary } from "../../api/reports";
import {
  artifactFolderLabel,
  artifactKindLabel,
  artifactPackageSummary,
  artifactTitle,
  evidenceStatusLabel,
  fileDisplayName,
  filePurpose,
  fileRoleSummary,
  formatArtifactTime,
  roleCountLabel,
} from "./artifactPresentation";
import { EvidenceDrawer } from "./EvidenceDrawer";
import { ReportMarkdownViewer } from "./ReportMarkdownViewer";
import { SourceDataViewer } from "./SourceDataViewer";

function roleLabel(role: ArtifactFile["role"]) {
  if (role === "main") return "主报告";
  if (role === "dashboard") return "看板";
  if (role === "data") return "数据";
  if (role === "raw") return "原始";
  if (role === "evidence") return "证据";
  return "附件";
}

function fileUrl(path: string) {
  return `/api/artifacts/file/${encodeURIComponent(path)}`;
}

function canRenderInline(file: ArtifactFile | null) {
  return !!file && (file.mediaType.startsWith("text/") || file.mediaType === "application/json");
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

  useEffect(() => {
    listArtifacts().then((items) => {
      setArtifacts(items);
      if (!activeId) {
        const matched = initialOpenPath ? items.find((item) => item.mainPath === initialOpenPath) : null;
        setActiveId((matched || items[0])?.id || null);
      }
    }).catch(() => undefined);
  }, [activeId, initialOpenPath]);

  useEffect(() => {
    if (!activeId) return;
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
  const roleCounts = useMemo(() => detail ? fileRoleSummary(detail.files) : null, [detail]);
  const hasSourceFiles = dataFiles.length > 0;
  const activeArtifact = detail?.artifact || artifacts.find((artifact) => artifact.id === activeId) || null;

  function openEvidenceSource(path: string, nextJsonPath: string | null) {
    const matched = detail?.files.find((file) => file.path.endsWith(path) || file.path === path);
    if (matched) {
      setSourcePreviewFile(matched);
      setSourcePreviewJsonPath(nextJsonPath);
      if (activeFile?.mediaType !== "text/markdown") {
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

  return (
    <div className="report-workspace-page">
      <header className="report-workspace-topbar">
        <div>
          <p>Report Workbench</p>
          <h2>报告工作台</h2>
        </div>
        <div className="report-workspace-context">
          {activeArtifact ? <span>{artifactTitle(activeArtifact)}</span> : <span>暂无产物</span>}
          {onClose ? (
            <button type="button" className="primary-button" onClick={onClose}>返回聊天</button>
          ) : (
            <a className="primary-button" href="/">返回聊天</a>
          )}
        </div>
      </header>
      <aside className="artifact-list-panel">
        <div className="section-heading">
          <span>调研产物包</span>
          <div className="section-actions">
            <button type="button" onClick={() => listArtifacts().then(setArtifacts)}>刷新</button>
          </div>
        </div>
        <p className="artifact-list-help">每一项代表一次工作流运行，里面包含主报告、看板、源数据和证据链。</p>
        <div className="artifact-list">
          {artifacts.map((artifact) => (
            <button key={artifact.id} type="button" className={artifact.id === activeId ? "active" : ""} onClick={() => setActiveId(artifact.id)}>
              <span className="artifact-kind-pill">{artifactKindLabel(artifact)}</span>
              <strong>{artifactTitle(artifact)}</strong>
              <span>{artifactPackageSummary(artifact)}</span>
              <small>{artifactFolderLabel(artifact)}</small>
            </button>
          ))}
        </div>
      </aside>

      <Group className="report-evidence-split" id="report-evidence-split" orientation="horizontal" defaultLayout={{ "report-reader-panel": 72, "report-evidence-panel": 28 }}>
        <Panel id="report-reader-panel" className="report-reader-panel" minSize="520px" defaultSize={72}>
          <main className="artifact-reader">
            {detail && activeFile ? (
              <>
                <header className="artifact-header">
                  <div>
                    <p>{artifactKindLabel(detail.artifact)} · {artifactFolderLabel(detail.artifact)}</p>
                    <h2>{artifactTitle(detail.artifact)}</h2>
                    <div className="artifact-meta-row">
                      <span>{roleCounts ? roleCountLabel(roleCounts) : "加载文件中"}</span>
                      <span>{evidenceStatusLabel(detail.evidence.length, hasSourceFiles)}</span>
                      <span>{formatArtifactTime(detail.artifact)}</span>
                    </div>
                  </div>
                  <div className="artifact-header-actions">
                    {onClose ? <button type="button" className="secondary-button" onClick={onClose}>返回聊天</button> : null}
                    <a className="secondary-button" href={fileUrl(activeFile.path)} target="_blank" rel="noreferrer">原始文件</a>
                  </div>
                </header>
                <section className="artifact-summary-strip">
                  <div>
                    <strong>产物关系</strong>
                    <p>当前选择的是一次 {artifactKindLabel(detail.artifact)} 工作流运行：{artifactPackageSummary(detail.artifact)}。下方标签页是这次运行生成的不同文件。</p>
                  </div>
                  <div>
                    <strong>证据口径</strong>
                    <p>{evidenceStatusLabel(detail.evidence.length, hasSourceFiles)}。报告正文里每个关键小节旁边会显示对应证据，点击后跳到原始源文件和 JSON path。</p>
                  </div>
                </section>
                <nav className="file-tabs">
                  {detail.files.map((file) => (
                    <button key={file.id} type="button" className={file.id === activeFile.id ? "active" : ""} onClick={() => openFileInReader(file)}>
                      <span>{roleLabel(file.role)}</span>
                      <small>{fileDisplayName(file)}</small>
                    </button>
                  ))}
                </nav>
                <section className="reader-surface">
                  {activeFile.mediaType === "text/markdown" ? (
                    <ReportMarkdownViewer
                      content={content}
                      reportKind={detail.artifact.reportKind}
                      evidence={detail.evidence}
                      onOpenSource={openEvidenceSource}
                    />
                  ) : activeFile.mediaType === "text/html" ? (
                    <iframe title={activeFile.path} src={fileUrl(activeFile.path)} />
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
                <EvidenceDrawer evidence={detail?.evidence || []} onOpenSource={openEvidenceSource} />
                <section className="source-file-list">
                  <div className="section-heading"><span>源数据</span><span>{dataFiles.length}</span></div>
                  {dataFiles.map((file) => (
                    <button key={file.id} type="button" className={activeFile?.id === file.id ? "active" : ""} onClick={() => openFileInReader(file)}>
                      <strong>{fileDisplayName(file)}</strong>
                      <span>{filePurpose(file)}</span>
                    </button>
                  ))}
                </section>
              </>
            )}
          </aside>
        </Panel>
      </Group>
    </div>
  );
}
