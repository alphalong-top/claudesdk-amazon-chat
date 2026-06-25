import { strict as assert } from "node:assert";
import { test } from "node:test";
import { commandMenuOpen, filterWorkflowCommands, workflowCommands } from "./workflowCommands";

test("workflow commands describe user-facing purpose beyond raw commands", () => {
  assert.equal(workflowCommands.length, 5);
  for (const command of workflowCommands) {
    assert.ok(command.title);
    assert.ok(command.summary.length > 12);
    assert.ok(command.parameters.length > 4);
    assert.ok(command.output.length > 4);
    assert.ok(command.template.startsWith(command.command));
    assert.equal(command.template.includes("helium tank"), false);
    assert.equal(command.template.includes("B07PWTJ4H1"), false);
  }
});

test("filterWorkflowCommands filters slash commands by command and Chinese copy", () => {
  assert.deepEqual(filterWorkflowCommands("/pro").map((item) => item.id), ["product-research"]);
  assert.deepEqual(filterWorkflowCommands("/评论").map((item) => item.id), ["review-analysis"]);
  assert.deepEqual(filterWorkflowCommands("/").map((item) => item.id), [
    "product-research",
    "category-selection",
    "keyword-research",
    "review-analysis",
    "amazon-analyse",
  ]);
  assert.deepEqual(filterWorkflowCommands("/ama").map((item) => item.id), ["amazon-analyse"]);
});

test("commandMenuOpen only opens for the first slash token", () => {
  assert.equal(commandMenuOpen("/"), true);
  assert.equal(commandMenuOpen("/key"), true);
  assert.equal(commandMenuOpen("  /review"), true);
  assert.equal(commandMenuOpen("/review-analysis B000RHMWBQ US"), false);
  assert.equal(commandMenuOpen("hello /review"), false);
});
