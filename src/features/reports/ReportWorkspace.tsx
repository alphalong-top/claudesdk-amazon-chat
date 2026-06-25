import { useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { getArtifact, listArtifacts, readArtifactFile, type ArtifactDetail, type ArtifactFile, type ArtifactSummary } from "../../api/reports";
import {
  artifactFolderLabel,
  artifactKindDescription,
  artifactKindLabel,
  artifactTitle,
  evidenceStatusLabel,
  fileDisplayName,
  filePurpose,
  fileRoleSummary,
  formatArtifactTime,
  roleCountLabel,
} from "./artifactPresentation";
import { EvidenceDrawer } from "./EvidenceDrawer";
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
    }).catch(() => undefined);
  }, [activeId, initialOpenPath]);

  useEffect(() => {
    if (!activeFile || !canRenderInline(activeFile)) {
      setContent("");
      return;
    }
    readArtifactFile(activeFile.path).then(setContent).catch((error) => setContent(String(error)));
  }, [activeFile]);

  const dataFiles = useMemo(() => detail?.files.filter((file) => file.role === "data" || file.role === "raw" || file.role === "evidence") || [], [detail]);
  const roleCounts = useMemo(() => detail ? fileRoleSummary(detail.files) : null, [detail]);
  const activeFilePurpose = activeFile ? filePurpose(activeFile) : "";
  const hasSourceFiles = dataFiles.length > 0;

  function openEvidenceSource(path: string, nextJsonPath: string | null) {
    const matched = detail?.files.find((file) => file.path.endsWith(path) || file.path === path);
    if (matched) {
      setActiveFile(matched);
      setJsonPath(nextJsonPath);
    }
  }

  return (
    <div className="report-workspace-page">
      <aside className="artifact-list-panel">
        <div className="section-heading">
          <span>调研产物</span>
          <div className="section-actions">
            <button type="button" onClick={() => listArtifacts().then(setArtifacts)}>刷新</button>
            {onClose ? (
              <button type="button" onClick={onClose}>返回聊天</button>
            ) : (
              <a href="/">返回聊天</a>
            )}
          </div>
        </div>
        <div className="artifact-list">
          {artifacts.map((artifact) => (
            <button key={artifact.id} type="button" className={artifact.id === activeId ? "active" : ""} onClick={() => setActiveId(artifact.id)}>
              <span className="artifact-kind-pill">{artifactKindLabel(artifact)}</span>
              <strong>{artifactTitle(artifact)}</strong>
              <span>{artifactKindDescription(artifact)}</span>
              <small>{formatArtifactTime(artifact)} · {artifactFolderLabel(artifact)}</small>
            </button>
          ))}
        </div>
      </aside>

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
                <strong>这是一组调研产物，不是三个孤立文件</strong>
                <p>{artifactKindDescription(detail.artifact)}</p>
              </div>
              <div>
                <strong>当前查看：{fileDisplayName(activeFile)}</strong>
                <p>{activeFilePurpose}</p>
              </div>
            </section>
            <nav className="file-tabs">
              {detail.files.map((file) => (
                <button key={file.id} type="button" className={file.id === activeFile.id ? "active" : ""} onClick={() => { setActiveFile(file); setJsonPath(null); }}>
                  <span>{roleLabel(file.role)}</span>
                  <small>{fileDisplayName(file)}</small>
                </button>
              ))}
            </nav>
            <section className="reader-surface">
              {activeFile.mediaType === "text/markdown" ? (
                <article className="markdown-body"><ReactMarkdown remarkPlugins={[remarkGfm]}>{content || "加载中..."}</ReactMarkdown></article>
              ) : activeFile.mediaType === "text/html" ? (
                <iframe title={activeFile.path} src={fileUrl(activeFile.path)} />
              ) : canRenderInline(activeFile) ? (
                <SourceDataViewer path={activeFile.path} content={content} jsonPath={jsonPath} />
              ) : (
                <div className="evidence-empty">此文件需要在新标签页查看。</div>
              )}
            </section>
          </>
        ) : (
          <div className="welcome-panel"><h3>暂无报告</h3><p>运行调研后，这里会显示报告、看板、源数据和证据链。</p></div>
        )}
      </main>

      <aside className="artifact-evidence-panel">
        <EvidenceDrawer evidence={detail?.evidence || []} onOpenSource={openEvidenceSource} />
        <section className="source-file-list">
          <div className="section-heading"><span>源数据</span><span>{dataFiles.length}</span></div>
          {dataFiles.map((file) => (
            <button key={file.id} type="button" className={activeFile?.id === file.id ? "active" : ""} onClick={() => { setActiveFile(file); setJsonPath(null); }}>
              <strong>{fileDisplayName(file)}</strong>
              <span>{filePurpose(file)}</span>
            </button>
          ))}
        </section>
      </aside>
    </div>
  );
}
