import { strict as assert } from "node:assert";
import { test } from "node:test";
import { credentialPreview, decryptSecret, encryptSecret, normalizeEncryptionKey, redactSecretText } from "./crypto.js";

test("encryptSecret round-trips without storing plaintext", () => {
  const key = normalizeEncryptionKey("0123456789abcdef0123456789abcdef");
  const encrypted = encryptSecret("sk-test-secret-123456", key);

  assert.equal(encrypted.encryptedValue.includes("sk-test"), false);
  assert.equal(decryptSecret(encrypted, key), "sk-test-secret-123456");
});

test("credentialPreview masks middle characters", () => {
  assert.equal(credentialPreview("sk-proj-abcdef1234567890"), "sk-pro...7890");
  assert.equal(credentialPreview("short"), "***");
});

test("redactSecretText removes common provider and MCP secrets", () => {
  const text = "https://mcp.sorftime.com?key=abc123 OPENAI_API_KEY=sk-secret SORFTIME_MCP_KEY=mcp-secret";

  assert.equal(redactSecretText(text).includes("abc123"), false);
  assert.equal(redactSecretText(text).includes("sk-secret"), false);
  assert.equal(redactSecretText(text).includes("mcp-secret"), false);
});
