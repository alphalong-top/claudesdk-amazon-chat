import { useMemo } from "react";
import { lookupJsonPath } from "../../lib/jsonPath";

function tryParseJson(content: string): unknown | null {
  try {
    return JSON.parse(content);
  } catch {
    return null;
  }
}

export function SourceDataViewer({
  path,
  content,
  jsonPath,
}: {
  path: string;
  content: string;
  jsonPath: string | null;
}) {
  const parsed = useMemo(() => tryParseJson(content), [content]);
  const selected = useMemo(() => parsed && jsonPath ? lookupJsonPath(parsed, jsonPath) : undefined, [parsed, jsonPath]);
  const display = selected === undefined ? content : JSON.stringify(selected, null, 2);

  return (
    <section className="source-viewer">
      <div className="source-header">
        <strong>{path}</strong>
        {jsonPath ? <span>{jsonPath}</span> : null}
      </div>
      <pre>{display}</pre>
    </section>
  );
}
