import { strict as assert } from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import express from "express";

test("artifact read routes do not scan report directories, while explicit refresh does", async () => {
  const previousCwd = process.cwd();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "amazonchat-artifacts-route-"));

  try {
    const { runMigrations } = await import("../db/migrate.js");
    runMigrations();

    process.chdir(root);
    const reportDir = path.join(root, "product-research-reports", "helium_US_20260626_120000");
    fs.mkdirSync(reportDir, { recursive: true });
    fs.writeFileSync(path.join(reportDir, "report.md"), "# Report", "utf8");

    const { artifactsRouter } = await import("./artifacts.js");

    const app = express();
    app.use("/api/artifacts", artifactsRouter);
    const server = app.listen(0);
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const baseUrl = `http://127.0.0.1:${address.port}`;

    try {
      const initial = await fetch(`${baseUrl}/api/artifacts`);
      assert.equal(initial.ok, true);
      assert.deepEqual(await initial.json(), []);

      const refreshed = await fetch(`${baseUrl}/api/artifacts/refresh`, { method: "POST" });
      assert.equal(refreshed.ok, true);
      const refreshPayload = await refreshed.json() as { artifacts: Array<{ id: string; mainPath: string; updatedAt: number }> };
      assert.equal(refreshPayload.artifacts.length, 1);
      assert.equal(refreshPayload.artifacts[0]?.mainPath, "product-research-reports/helium_US_20260626_120000/report.md");

      const detailAfterRefresh = await fetch(`${baseUrl}/api/artifacts/${refreshPayload.artifacts[0]?.id}`);
      assert.equal(detailAfterRefresh.ok, true);
      const detailPayload = await detailAfterRefresh.json() as { artifact: { updatedAt: number } };
      assert.equal(detailPayload.artifact.updatedAt, refreshPayload.artifacts[0]?.updatedAt);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(root, { recursive: true, force: true });
  }
});
