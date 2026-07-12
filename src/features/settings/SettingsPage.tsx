import { useEffect, useMemo, useState } from "react";
import {
  getSettings,
  deleteSecret,
  saveProviderSettings,
  saveSorftimeSettings,
  testProviderSettings,
  testSorftimeSettings,
  type SettingsPayload,
} from "../../api/settings";

export function SettingsPage({
  onClose,
  onProviderSaved,
}: {
  onClose?: () => void;
  onProviderSaved?: () => Promise<void> | void;
}) {
  const [settings, setSettings] = useState<SettingsPayload | null>(null);
  const [provider, setProvider] = useState<"codex" | "claude">("codex");
  const [model, setModel] = useState("");
  const [reasoningEffort, setReasoningEffort] = useState("xhigh");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [mcpKey, setMcpKey] = useState("");
  const [mcpUrl, setMcpUrl] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    getSettings().then((payload) => {
      setSettings(payload);
      setProvider(payload.provider.provider || "codex");
      setModel(payload.provider.model || "");
      setReasoningEffort(payload.provider.reasoningEffort || "xhigh");
      setBaseUrl(payload.provider.baseUrl || "");
      setMcpUrl(payload.sorftime.mcpUrl || "https://mcp.sorftime.com");
    }).catch((error) => setStatus(error instanceof Error ? error.message : String(error)));
  }, []);

  const providerDefaults = useMemo(
    () => settings?.defaults.providers.find((item) => item.provider === provider),
    [provider, settings],
  );

  async function saveProvider() {
    const secret = await saveProviderSettings({
      provider,
      model: model || providerDefaults?.recommendedModels[0],
      reasoningEffort: provider === "codex"
        ? (reasoningEffort || providerDefaults?.defaultReasoningEffort)
        : undefined,
      baseUrl: baseUrl || providerDefaults?.defaultBaseUrl,
      apiKey: apiKey || undefined,
    });
    setApiKey("");
    setSettings((previous) => previous ? {
      ...previous,
      provider: { provider, model, reasoningEffort: provider === "codex" ? reasoningEffort : undefined, baseUrl },
      secrets: { ...previous.secrets, providerApiKey: secret },
    } : previous);
    try {
      await onProviderSaved?.();
    } catch {
      // The provider save succeeded; the workspace can reload defaults on its next mount.
    }
    setStatus("AI 配置已保存");
  }

  function changeProvider(nextProvider: "codex" | "claude") {
    const defaults = settings?.defaults.providers.find((item) => item.provider === nextProvider);
    setProvider(nextProvider);
    setModel(defaults?.recommendedModels[0] || "");
    setReasoningEffort(defaults?.defaultReasoningEffort || "xhigh");
    setBaseUrl(defaults?.defaultBaseUrl || "");
  }

  async function saveSorftime() {
    const secret = await saveSorftimeSettings({ mcpKey: mcpKey || undefined, mcpUrl });
    setMcpKey("");
    setSettings((previous) => previous ? {
      ...previous,
      sorftime: { mcpUrl },
      secrets: { ...previous.secrets, sorftimeMcpKey: secret },
    } : previous);
    setStatus("Sorftime MCP 配置已保存");
  }

  async function testProvider() {
    const result = await testProviderSettings();
    setStatus(result.message);
  }

  async function testSorftime() {
    const result = await testSorftimeSettings();
    setStatus(result.message);
  }

  async function removeProviderKey() {
    await deleteSecret("provider_api_key");
    setSettings((previous) => previous ? {
      ...previous,
      secrets: { ...previous.secrets, providerApiKey: { hasSecret: false, preview: null } },
    } : previous);
    setStatus("AI Provider 密钥已移除");
  }

  async function removeSorftimeKey() {
    await deleteSecret("sorftime_mcp_key");
    setSettings((previous) => previous ? {
      ...previous,
      secrets: { ...previous.secrets, sorftimeMcpKey: { hasSecret: false, preview: null } },
    } : previous);
    setStatus("Sorftime MCP 密钥已移除");
  }

  return (
    <main className="settings-page">
      <header className="artifact-header">
        <div>
          <p>System Settings</p>
          <h2>系统配置</h2>
        </div>
        {onClose ? (
          <button type="button" className="secondary-button settings-close-button" onClick={onClose}>关闭</button>
        ) : (
          <a className="secondary-button settings-close-button" href="/">返回工作台</a>
        )}
      </header>

      {status ? <div className="settings-status">{status}</div> : null}

      {settings ? (
        <section className={`settings-runtime ${settings.runtime.webChatFallback.enabled ? "enabled" : ""}`}>
          <div>
            <strong>Web 聊天后端兜底</strong>
            <p>{settings.runtime.webChatFallback.description}</p>
          </div>
          <div className="runtime-flags">
            <span className={settings.runtime.webChatFallback.ai ? "on" : ""}>AI {settings.runtime.webChatFallback.ai ? "开启" : "关闭"}</span>
            <span className={settings.runtime.webChatFallback.mcp ? "on" : ""}>MCP {settings.runtime.webChatFallback.mcp ? "开启" : "关闭"}</span>
          </div>
        </section>
      ) : null}

      <section className="settings-grid">
        <form className="settings-card" onSubmit={(event) => { event.preventDefault(); saveProvider(); }}>
          <div className="section-heading"><span>AI Provider</span></div>
          <label>
            <span>Provider</span>
            <select value={provider} onChange={(event) => changeProvider(event.target.value as "codex" | "claude")}>
              {settings?.defaults.providers.map((item) => (
                <option key={item.provider} value={item.provider}>{item.label}</option>
              ))}
            </select>
          </label>
          <label>
            <span>Model</span>
            {provider === "codex" ? (
              <select value={model || providerDefaults?.recommendedModels[0] || ""} onChange={(event) => setModel(event.target.value)}>
                {providerDefaults?.recommendedModels.map((item) => (
                  <option key={item} value={item}>{item}</option>
                ))}
              </select>
            ) : (
              <input value={model} onChange={(event) => setModel(event.target.value)} placeholder={providerDefaults?.recommendedModels[0] || "claude-3-5-sonnet-latest"} />
            )}
          </label>
          {provider === "codex" ? (
            <label>
              <span>Reasoning effort</span>
              <select value={reasoningEffort} onChange={(event) => setReasoningEffort(event.target.value)}>
                {providerDefaults?.reasoningEfforts?.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </label>
          ) : null}
          <label>
            <span>Base URL</span>
            <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder={providerDefaults?.defaultBaseUrl || "默认"} />
          </label>
          <label>
            <span>API Key {settings?.secrets.providerApiKey.hasSecret ? `(${settings.secrets.providerApiKey.preview})` : ""}</span>
            <input value={apiKey} onChange={(event) => setApiKey(event.target.value)} type="password" autoComplete="off" placeholder="留空则不修改已保存密钥" />
          </label>
          <div className="settings-actions">
            <button type="button" className="secondary-button" onClick={testProvider}>测试</button>
            <button type="button" className="secondary-button" onClick={removeProviderKey} disabled={!settings?.secrets.providerApiKey.hasSecret}>移除密钥</button>
            <button type="submit" className="primary-button">保存 AI 配置</button>
          </div>
        </form>

        <form className="settings-card" onSubmit={(event) => { event.preventDefault(); saveSorftime(); }}>
          <div className="section-heading"><span>Sorftime MCP</span></div>
          <label>
            <span>MCP URL</span>
            <input value={mcpUrl} onChange={(event) => setMcpUrl(event.target.value)} placeholder="https://mcp.sorftime.com" />
          </label>
          <label>
            <span>MCP Key {settings?.secrets.sorftimeMcpKey.hasSecret ? `(${settings.secrets.sorftimeMcpKey.preview})` : ""}</span>
            <input value={mcpKey} onChange={(event) => setMcpKey(event.target.value)} type="password" autoComplete="off" placeholder="留空则不修改已保存密钥" />
          </label>
          <div className="settings-copy">
            <strong>密钥只保存在后端数据库</strong>
            <p>前端只会看到 masked preview。运行时由后端注入给 Codex/Claude 子进程，不写入提示词和工具展示。</p>
          </div>
          <div className="settings-actions">
            <button type="button" className="secondary-button" onClick={testSorftime}>测试</button>
            <button type="button" className="secondary-button" onClick={removeSorftimeKey} disabled={!settings?.secrets.sorftimeMcpKey.hasSecret}>移除密钥</button>
            <button type="submit" className="primary-button">保存 Sorftime 配置</button>
          </div>
        </form>
      </section>
    </main>
  );
}
