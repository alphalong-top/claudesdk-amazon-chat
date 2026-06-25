import { strict as assert } from "node:assert";
import path from "node:path";
import { test } from "node:test";
import { resolveDatabasePath } from "./client.js";

test("resolveDatabasePath isolates node test runs from production sqlite", () => {
  const resolved = resolveDatabasePath({
    env: {
      DATABASE_URL: "./amazonchat.db",
      NODE_TEST_CONTEXT: "child-v8",
      NODE_TEST_WORKER_ID: "1",
    },
    cwd: "/repo",
    pid: 12345,
  });

  assert.equal(resolved, path.join("/repo", ".tmp", "test-databases", "amazonchat-12345-1.db"));
});

test("resolveDatabasePath preserves explicit test database override", () => {
  const resolved = resolveDatabasePath({
    env: {
      DATABASE_URL: "./amazonchat.db",
      TEST_DATABASE_URL: "/tmp/custom-test.db",
      NODE_TEST_CONTEXT: "child-v8",
    },
    cwd: "/repo",
    pid: 12345,
  });

  assert.equal(resolved, "/tmp/custom-test.db");
});

test("resolveDatabasePath keeps production database outside node test", () => {
  const resolved = resolveDatabasePath({
    env: { DATABASE_URL: "./amazonchat.db" },
    cwd: "/repo",
    pid: 12345,
  });

  assert.equal(resolved, "./amazonchat.db");
});
