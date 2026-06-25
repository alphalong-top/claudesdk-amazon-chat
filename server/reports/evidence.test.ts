import { strict as assert } from "node:assert";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { parseEvidenceManifest } from "./evidence.js";

test("parseEvidenceManifest normalizes claim provenance", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "amazonchat-evidence-"));
  const file = path.join(root, "evidence.json");
  fs.writeFileSync(file, JSON.stringify({
    claims: [
      {
        id: "decision-score",
        text: "建议谨慎进入",
        kind: "agent_judgment",
        sourceFilePath: "data.json",
        jsonPath: "$.decision",
        quote: "score: 62",
      },
    ],
  }));

  const claims = parseEvidenceManifest(file);

  assert.deepEqual(claims, [
    {
      claimId: "decision-score",
      claimText: "建议谨慎进入",
      claimKind: "agent_judgment",
      sourceFilePath: "data.json",
      jsonPath: "$.decision",
      rowSelector: {},
      quote: "score: 62",
    },
  ]);
});
