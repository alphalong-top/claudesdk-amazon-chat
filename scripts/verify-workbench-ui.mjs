import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const baseUrl = process.env.WORKBENCH_URL || "http://127.0.0.1:3005";
const screenshotDir = new URL("../tmp/playwright/", import.meta.url);

async function assertSettingsButtonDoesNotOverlapStatus(page) {
  const result = await page.evaluate(() => {
    const settings = document.querySelector(".floating-settings-button")?.getBoundingClientRect();
    const statusBadge = document.querySelector(".status-badge")?.getBoundingClientRect();
    const runPill = document.querySelector(".run-pill")?.getBoundingClientRect();
    const timelineHeading = document.querySelector(".tool-timeline .section-heading")?.getBoundingClientRect();
    const plain = (rect) =>
      rect
        ? {
            x: rect.x,
            y: rect.y,
            width: rect.width,
            height: rect.height,
            right: rect.right,
            bottom: rect.bottom,
          }
        : null;
    const intersects = (a, b) => !!a && !!b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

    return {
      settings: plain(settings),
      statusBadge: plain(statusBadge),
      runPill: plain(runPill),
      timelineHeading: plain(timelineHeading),
      overlapsStatus: intersects(settings, statusBadge),
      overlapsRunPill: intersects(settings, runPill),
      overlapsTimelineHeading: intersects(settings, timelineHeading),
    };
  });

  if (result.overlapsStatus || result.overlapsRunPill || result.overlapsTimelineHeading) {
    throw new Error(`settings button overlaps workbench status controls: ${JSON.stringify(result)}`);
  }
}

async function main() {
  await mkdir(screenshotDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "亚马逊卖家调研" }).waitFor();
  await page.getByRole("button", { name: "新建调研" }).click();
  await page.locator(".template-grid").waitFor();
  await assertSettingsButtonDoesNotOverlapStatus(page);
  await page.screenshot({ path: new URL("home.png", screenshotDir).pathname, fullPage: true });

  await page.locator(".template-grid").getByRole("button", { name: /产品深度调研/ }).click();
  const composer = page.locator("textarea");
  await composer.waitFor();
  const filled = await composer.inputValue();
  if (filled !== '/product-research "请输入关键词" US') {
    throw new Error(`workflow card should fill composer, got ${filled}`);
  }
  if ((await page.locator(".chat-message.user").count()) !== 0) {
    throw new Error("workflow card unexpectedly sent a message");
  }
  const categoryCommand = await page.locator(".template-grid").getByRole("button", { name: /品类选品/ }).locator(".workflow-card-command").textContent();
  if (categoryCommand !== "/category-selection 请输入品类词 US --limit 50") {
    throw new Error(`workflow command should render in full, got ${categoryCommand}`);
  }

  await page.getByRole("button", { name: "报告工作台", exact: true }).click();
  await page.getByRole("heading", { name: "报告工作台" }).waitFor();
  await page.getByText("调研产物包").waitFor();
  await page.getByText("按功能分组，组内按运行时间从新到旧排列。").waitFor();
  await page.locator(".artifact-search-input").waitFor();
  const artifactGroups = page.locator(".artifact-kind-group");
  await artifactGroups.first().waitFor();
  const groupCount = await artifactGroups.count();
  if (groupCount < 1) {
    throw new Error("report workbench should group artifacts by workflow kind");
  }
  await page.getByText("产品深度调研").first().waitFor();
  for (let index = 0; index < groupCount; index += 1) {
    const dates = await artifactGroups.nth(index).locator("button .artifact-run-date").evaluateAll((nodes) => nodes.map((node) => node.textContent || ""));
    const sortedDates = [...dates].sort().reverse();
    if (dates.join("|") !== sortedDates.join("|")) {
      throw new Error(`artifact group ${index + 1} should be sorted by run date, got ${JSON.stringify(dates)}`);
    }
  }
  await page.locator(".report-markdown").waitFor();
  await page.locator(".report-evidence-row.has-evidence .report-evidence-trigger").first().waitFor();
  await page.screenshot({ path: new URL("reports.png", screenshotDir).pathname, fullPage: true });

  const inlineEvidenceCount = await page.locator(".report-evidence-row.has-evidence .report-evidence-trigger").count();
  if (inlineEvidenceCount > 0) {
    await page.locator(".report-evidence-row.has-evidence .report-evidence-trigger").first().click();
    await page.getByText("当前证据来源").waitFor();
    await page.locator(".inline-source-panel .source-viewer").waitFor();
    await page.screenshot({ path: new URL("report-inline-evidence.png", screenshotDir).pathname, fullPage: true });
  } else {
    throw new Error("report body should expose evidence next to matching content blocks");
  }

  await page.getByRole("button", { name: "返回聊天" }).first().click();
  await page.getByRole("heading", { name: "亚马逊卖家调研" }).waitFor();
  const stillFilled = await composer.inputValue();
  if (stillFilled !== '/product-research "请输入关键词" US') {
    throw new Error("returning from reports should preserve chat composer state");
  }

  await page.getByLabel("系统配置").click();
  await page.getByRole("heading", { name: "系统配置" }).waitFor();
  await page.getByText("Web 聊天后端兜底").waitFor();
  await page.screenshot({ path: new URL("settings.png", screenshotDir).pathname, fullPage: true });
  await page.getByRole("button", { name: "关闭" }).click();
  await page.getByRole("heading", { name: "亚马逊卖家调研" }).waitFor();

  await browser.close();
  console.log(`Workbench UI verified at ${baseUrl}`);
  console.log(`Screenshots: ${screenshotDir.pathname}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
