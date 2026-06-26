export interface WorkbenchLocationState {
  settingsOpen: boolean;
  reportWorkspaceOpen: boolean;
  initialReportPath: string | null;
  conversationId: string | null;
}

export function parseWorkbenchLocation(search: string): WorkbenchLocationState {
  const params = new URLSearchParams(search);
  const conversationId = params.get("conversation");
  const legacyReport = params.get("report");
  if (legacyReport) {
    return {
      settingsOpen: false,
      reportWorkspaceOpen: true,
      initialReportPath: legacyReport,
      conversationId,
    };
  }
  const workspace = params.get("workspace");
  return {
    settingsOpen: workspace === "settings",
    reportWorkspaceOpen: workspace === "reports",
    initialReportPath: params.get("open"),
    conversationId,
  };
}

export function buildWorkbenchUrl(state: WorkbenchLocationState): string {
  const params = new URLSearchParams();
  if (state.conversationId) params.set("conversation", state.conversationId);
  if (state.settingsOpen) {
    params.set("workspace", "settings");
    return `/?${params.toString()}`;
  }
  if (state.reportWorkspaceOpen) {
    params.set("workspace", "reports");
    if (state.initialReportPath) params.set("open", state.initialReportPath);
    return `/?${params.toString()}`;
  }
  return params.size ? `/?${params.toString()}` : "/";
}
