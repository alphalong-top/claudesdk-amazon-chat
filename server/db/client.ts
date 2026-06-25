import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema.js";

interface ResolveDatabasePathInput {
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  pid?: number;
}

export function resolveDatabasePath(input: ResolveDatabasePathInput = {}): string {
  const env = input.env || process.env;
  const cwd = input.cwd || process.cwd();
  const pid = input.pid || process.pid;

  if (env.TEST_DATABASE_URL) return env.TEST_DATABASE_URL;

  if (env.NODE_TEST_CONTEXT || env.NODE_TEST_WORKER_ID) {
    const workerId = env.NODE_TEST_WORKER_ID || "0";
    return path.join(cwd, ".tmp", "test-databases", `amazonchat-${pid}-${workerId}.db`);
  }

  return env.DATABASE_URL || "./amazonchat.db";
}

const dbPath = resolveDatabasePath();
if (dbPath !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
const sqlite = new Database(dbPath);
sqlite.pragma("journal_mode = WAL");
sqlite.pragma("foreign_keys = ON");

export const db = drizzle(sqlite, { schema });
export type AppDb = typeof db;
