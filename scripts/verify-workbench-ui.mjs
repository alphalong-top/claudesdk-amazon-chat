import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const baseUrl = process.env.WORKBENCH_URL || "http://127.0.0.1:3005";
const screenshotDir = new URL("../tmp/playwright/", import.meta.url);

async function main() {
  await mkdir(screenshotDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

  await page.goto(baseUrl, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "亚马逊卖家调研" }).waitFor();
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

  await page.getByRole("button", { name: "报告工作台" }).click();
  await page.getByRole("heading", { name: "报告工作台" }).waitFor();
  await page.getByText("调研产物包").waitFor();
  await page.getByText("产物关系").waitFor();
  await page.getByText("证据口径").waitFor();
  await page.screenshot({ path: new URL("reports.png", screenshotDir).pathname, fullPage: true });

  const evidenceCount = await page.locator(".evidence-card").count();
  if (evidenceCount > 0) {
    await page.locator(".evidence-card").first().click();
    await page.locator(".source-viewer").waitFor();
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
