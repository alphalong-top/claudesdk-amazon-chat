export interface WorkbenchLocationState {
  settingsOpen: boolean;
  reportWorkspaceOpen: boolean;
  initialReportPath: string | null;
}

export function parseWorkbenchLocation(search: string): WorkbenchLocationState {
  const params = new URLSearchParams(search);
  const legacyReport = params.get("report");
  if (legacyReport) {
    return {
      settingsOpen: false,
      reportWorkspaceOpen: true,
      initialReportPath: legacyReport,
    };
  }
  const workspace = params.get("workspace");
  return {
    settingsOpen: workspace === "settings",
    reportWorkspaceOpen: workspace === "reports",
    initialReportPath: params.get("open"),
  };
}

export function buildWorkbenchUrl(state: WorkbenchLocationState): string {
  if (state.settingsOpen) return "/?workspace=settings";
  if (state.reportWorkspaceOpen) {
    const params = new URLSearchParams({ workspace: "reports" });
    if (state.initialReportPath) params.set("open", state.initialReportPath);
    return `/?${params.toString()}`;
  }
  return "/";
}
