import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { AppShell } from "./app/AppShell";
import { ReportWorkspace } from "./features/reports/ReportWorkspace";
import { SettingsPage } from "./features/settings/SettingsPage";
import "./styles/theme.css";

function MarkdownReportReader({ path }: { path: string }) {
  const [content, setContent] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    fetch(`/${path}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((text) => {
        if (!cancelled) setContent(text);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });

    return () => {
      cancelled = true;
    };
  }, [path]);

  return (
    <main className="report-reader-page">
      <header className="workspace-header">
        <div>
          <p>AmazonChat Report</p>
          <h2>{path.split("/").pop()}</h2>
        </div>
        <a className="secondary-button" href={`/${path}`}>原始文件</a>
      </header>
      {error ? (
        <div className="message-body">无法加载报告：{error}</div>
      ) : (
        <article className="message-body">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content || "加载中..."}</ReactMarkdown>
        </article>
      )}
    </main>
  );
}

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const reportPath = params.get("report");
  const workspace = params.get("workspace");
  if (workspace === "reports") return <ReportWorkspace />;
  if (workspace === "settings") return <SettingsPage />;
  if (reportPath) return <MarkdownReportReader path={reportPath} />;
  return <AppShell />;
}
