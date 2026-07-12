import { strict as assert } from "node:assert";
import { test } from "node:test";
import express from "express";
import { runMigrations } from "../db/migrate.js";
import { settingsRouter } from "./settings.js";

runMigrations();

test("settings route exposes and validates Codex model defaults", async () => {
  const app = express();
  app.use(express.json());
  app.use("/api/settings", settingsRouter);
  const server = app.listen(0);
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const initial = await fetch(`${baseUrl}/api/settings`);
    assert.equal(initial.ok, true);
    const initialPayload = await initial.json() as {
      provider: { model: string; reasoningEffort: string };
      defaults: { providers: Array<{ provider: string; recommendedModels: string[]; reasoningEfforts?: Array<{ value: string }> }> };
    };
    assert.deepEqual(initialPayload.provider, {
      provider: "codex",
      model: "gpt-5.6-terra",
      reasoningEffort: "xhigh",
    });
    const codexDefaults = initialPayload.defaults.providers.find((item) => item.provider === "codex");
    assert.deepEqual(codexDefaults?.recommendedModels, ["gpt-5.6-terra", "gpt-5.6-sol", "gpt-5.6-luna"]);
    assert.deepEqual(codexDefaults?.reasoningEfforts?.map((item) => item.value), ["low", "medium", "high", "xhigh"]);

    const saved = await fetch(`${baseUrl}/api/settings/provider`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "codex", model: "gpt-5.6-sol", reasoningEffort: "high" }),
    });
    assert.equal(saved.ok, true);

    const reloaded = await fetch(`${baseUrl}/api/settings`);
    const reloadedPayload = await reloaded.json() as { provider: { model: string; reasoningEffort: string } };
    assert.equal(reloadedPayload.provider.model, "gpt-5.6-sol");
    assert.equal(reloadedPayload.provider.reasoningEffort, "high");

    const rejected = await fetch(`${baseUrl}/api/settings/provider`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "codex", model: "gpt-5.6-terra", reasoningEffort: "max" }),
    });
    assert.equal(rejected.status, 400);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
