import { eq } from "drizzle-orm";
import { db } from "../client.js";
import { appSettings, secretConfigs } from "../schema.js";
import { credentialPreview, decryptSecret, encryptSecret, normalizeEncryptionKey } from "../../security/crypto.js";

function encryptionKey() {
  return normalizeEncryptionKey(process.env.APP_ENCRYPTION_KEY || "");
}

export function getJsonSetting<T>(key: string, fallback: T): T {
  const row = db.select().from(appSettings).where(eq(appSettings.key, key)).get();
  return row ? JSON.parse(row.valueJson) as T : fallback;
}

export function setJsonSetting(key: string, value: unknown): void {
  const valueJson = JSON.stringify(value);
  db.insert(appSettings)
    .values({ key, valueJson, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: appSettings.key,
      set: { valueJson, updatedAt: new Date() },
    })
    .run();
}

export function setSecret(key: string, value: string): void {
  const encrypted = encryptSecret(value, encryptionKey());
  db.insert(secretConfigs)
    .values({
      key,
      encryptedValue: encrypted.encryptedValue,
      iv: encrypted.iv,
      authTag: encrypted.authTag,
      preview: credentialPreview(value),
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: secretConfigs.key,
      set: {
        encryptedValue: encrypted.encryptedValue,
        iv: encrypted.iv,
        authTag: encrypted.authTag,
        preview: credentialPreview(value),
        updatedAt: new Date(),
      },
    })
    .run();
}

export function getSecretValue(key: string): string | undefined {
  const row = db.select().from(secretConfigs).where(eq(secretConfigs.key, key)).get();
  if (!row) return undefined;

  return decryptSecret(
    {
      encryptedValue: row.encryptedValue,
      iv: row.iv,
      authTag: row.authTag,
    },
    encryptionKey(),
  );
}

export function getSecretPreview(key: string): { hasSecret: boolean; preview: string | null } {
  const row = db.select().from(secretConfigs).where(eq(secretConfigs.key, key)).get();
  return { hasSecret: !!row, preview: row?.preview || null };
}

export function deleteSecret(key: string): void {
  db.delete(secretConfigs).where(eq(secretConfigs.key, key)).run();
}
