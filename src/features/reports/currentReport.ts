import type { ArtifactSummary } from "../../api/reports";
import type { WorkbenchMessage } from "../../types/workbench";
import { compareArtifactsByRunTime } from "./artifactPresentation";

export type CurrentReportSelection = {
  artifact: ArtifactSummary | null;
  artifacts: ArtifactSummary[];
  matched: boolean;
  reason: "conversation" | "latest" | "empty";
};

export type CurrentReportContext = {
  conversationId?: string | null;
  runId?: string | null;
};

const REPORT_PATH_PATTERN = /(?:reports|review-analysis-reports|category-reports|keyword-reports|product-research-reports)\/[^\s"'`<>()\[\]]+\.(?:md|html|json)/gi;

function messageText(message: WorkbenchMessage): string {
  return message.parts
    .map((part) => (part.type === "text" ? part.text : ""))
    .join("")
    .trim();
}

function recentConversationText(messages: WorkbenchMessage[]): string {
  let lastUserIndex = -1;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.role === "user") {
      lastUserIndex = index;
      break;
    }
  }

  const relevantMessages = lastUserIndex >= 0 ? messages.slice(lastUserIndex) : messages;
  return relevantMessages.map(messageText).join("\n");
}

function normalize(value: string): string {
  return value
    .replace(/\r\n/g, "\n")
    .replace(/[_./\\-]+/g, " ")
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function artifactFolder(artifact: ArtifactSummary): string {
  return typeof artifact.metadata.folder === "string" ? artifact.metadata.folder : "";
}

function artifactSearchText(artifact: ArtifactSummary): string {
  return normalize([artifact.title, artifact.mainPath, artifact.rootDir, artifactFolder(artifact)].join(" "));
}

function artifactMatchesPath(artifact: ArtifactSummary, publicPath: string): boolean {
  const path = publicPath.replace(/^\/+/, "");
  if (artifact.mainPath === path) return true;

  const folder = artifactFolder(artifact).replace(/\/+$/, "");
  if (folder && (path === folder || path.startsWith(`${folder}/`))) return true;

  const root = artifact.rootDir.replace(/\/+$/, "");
  if (root && path.startsWith(`${root}/${artifact.title}`)) return true;

  return false;
}

function scoreArtifact(artifact: ArtifactSummary, text: string, pathHints: string[]): number {
  const normalizedText = normalize(text);
  let score = 0;

  if (pathHints.some((path) => artifactMatchesPath(artifact, path))) score += 1000;

  const candidateTexts = [
    artifactSearchText(artifact),
    normalize(artifact.title),
    normalize(artifact.mainPath),
    normalize(artifact.rootDir),
    normalize(artifactFolder(artifact)),
  ].filter(Boolean);

  for (const candidate of candidateTexts) {
    if (normalizedText.includes(candidate)) score += 260;
  }

  const titleTokens = normalize(artifact.title)
    .split(" ")
    .filter((token) => token.length >= 3);

  let tokenHits = 0;
  for (const token of titleTokens) {
    if (normalizedText.includes(token)) tokenHits += 1;
  }
  score += tokenHits * 30;

  const kind = normalize(artifact.reportKind || "");
  if (kind && normalizedText.includes(kind)) score += 40;

  return score;
}

function artifactHasExplicitPathHint(artifact: ArtifactSummary, pathHints: string[]): boolean {
  return pathHints.some((path) => artifactMatchesPath(artifact, path));
}

export function selectCurrentReport(
  messages: WorkbenchMessage[],
  artifacts: ArtifactSummary[],
  context: CurrentReportContext = {},
): CurrentReportSelection {
  if (artifacts.length === 0) {
    return { artifact: null, artifacts: [], matched: false, reason: "empty" };
  }

  const orderedArtifacts = [...artifacts].sort(compareArtifactsByRunTime);
  if (context.runId) {
    const runArtifact = orderedArtifacts.find((artifact) => artifact.runId === context.runId);
    if (runArtifact) return { artifact: runArtifact, artifacts: [runArtifact], matched: true, reason: "conversation" };
  }

  if (context.conversationId) {
    const conversationArtifacts = orderedArtifacts.filter((artifact) => artifact.conversationId === context.conversationId);
    if (conversationArtifacts.length > 0) {
      return { artifact: conversationArtifacts[0], artifacts: conversationArtifacts, matched: true, reason: "conversation" };
    }
  }

  const text = recentConversationText(messages);
  const pathHints = Array.from(text.matchAll(REPORT_PATH_PATTERN), (match) => match[0]);

  let bestArtifact = orderedArtifacts[0];
  let bestScore = -1;
  let bestMatched = false;

  for (const artifact of orderedArtifacts) {
    const score = scoreArtifact(artifact, text, pathHints);
    const matched = artifactHasExplicitPathHint(artifact, pathHints);
    if (score > bestScore || (score === bestScore && compareArtifactsByRunTime(artifact, bestArtifact) < 0)) {
      bestArtifact = artifact;
      bestScore = score;
      bestMatched = matched;
    }
  }

  const matched = bestMatched && bestScore > 0;
  return { artifact: bestArtifact, artifacts: matched ? [bestArtifact] : [], matched, reason: matched ? "conversation" : "latest" };
}
