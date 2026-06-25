export function shouldShowSettingsLink(error: string | null | undefined): boolean {
  return !!error && error.includes("系统配置");
}
