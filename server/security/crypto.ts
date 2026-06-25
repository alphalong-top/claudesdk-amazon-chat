import crypto from "node:crypto";

export interface EncryptedSecret {
  encryptedValue: string;
  iv: string;
  authTag: string;
}

export function normalizeEncryptionKey(raw: string): Buffer {
  if (!raw) throw new Error("APP_ENCRYPTION_KEY is required");
  if (/^[a-f0-9]{64}$/i.test(raw)) return Buffer.from(raw, "hex");
  if (raw.length === 32) return Buffer.from(raw, "utf8");

  const decoded = Buffer.from(raw, "base64");
  if (decoded.length === 32) return decoded;

  throw new Error("APP_ENCRYPTION_KEY must be 32 utf8 chars, 64 hex chars, or 32 bytes base64");
}

export function encryptSecret(value: string, key: Buffer): EncryptedSecret {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    encryptedValue: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
  };
}

export function decryptSecret(secret: EncryptedSecret, key: Buffer): string {
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(secret.iv, "base64"));
  decipher.setAuthTag(Buffer.from(secret.authTag, "base64"));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(secret.encryptedValue, "base64")),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}

export function credentialPreview(value: string, front = 6, back = 4): string {
  if (!value || value.length <= front + back) return "***";
  return `${value.slice(0, front)}...${value.slice(-back)}`;
}

export function redactSecretText(value: string): string {
  return value
    .replace(/(key=)[^&\s"']+/gi, "$1[REDACTED]")
    .replace(/(OPENAI_API_KEY=)[^\s"']+/g, "$1[REDACTED]")
    .replace(/(CODEX_API_KEY=)[^\s"']+/g, "$1[REDACTED]")
    .replace(/(ANTHROPIC_API_KEY=)[^\s"']+/g, "$1[REDACTED]")
    .replace(/(SORFTIME_MCP_KEY=)[^\s"']+/g, "$1[REDACTED]")
    .replace(/sk-[A-Za-z0-9_-]{8,}/g, "[REDACTED_API_KEY]");
}
