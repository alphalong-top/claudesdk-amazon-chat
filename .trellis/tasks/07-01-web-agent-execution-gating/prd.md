# Gate web agent workflow execution

## Goal

Make the web chat agent behave like an Amazon seller assistant, not a local development agent: it must not expose Trellis/local Codex workflow internals to browser users, and it must not generate research reports from exploratory natural-language consultation unless the user explicitly asks to execute a workflow.

The immediate user-reported failures:

1. The web agent replied: "我会使用 trellis-start 读取项目上下文，然后按 product-research 技能执行这次选品调研。"
2. The user asked the agent for product keyword ideas / ASIN reverse keyword guidance before using a command, but the agent generated a product-research report anyway.
3. The generated report content seemed keyword-related, but the artifact/report type was product-research, which mismatches the user's intent.

## Background / Evidence

- `server/agents/codex-agent.ts` builds the web Codex prompt with the project working directory, `.agents/skills`, and `.claude/skills` paths visible to the agent. This makes local development skills such as Trellis discoverable to the web agent.
- `server/agents/system-prompt.ts` describes Amazon workflows and report output directories, but it does not explicitly forbid mentioning Trellis, Superpowers planning, or local development workflow internals to browser users.
- `server/agents/system-prompt.ts` lists workflow triggers as slash commands (`/product-research`, `/keyword-research`, etc.), but it does not explicitly say natural-language consultation is not permission to generate a report.
- `server/agent-ui/command-validation.ts` only validates slash-command syntax when the user text starts with `/`; natural-language messages pass through to the agent unchanged.
- `server/agents/system-prompt.ts` maps product-research to `product-research-reports/` and keyword-research to `keyword-reports/`; therefore keyword discovery / ASIN reverse keyword intent should not silently fall into product-research output.

## Requirements

### R1. Hide local development workflow internals from web users

The web chat agent must not mention or claim to use Trellis, Superpowers planning, local Codex development workflow, `.trellis`, `trellis-start`, `trellis-before-dev`, local task systems, or AGENTS/CLAUDE planning instructions in browser-facing replies.

- Trellis remains the local engineering workflow for this repository.
- The web agent persona remains "AmazonChat seller research assistant".
- Internal implementation details may still exist on disk, but the prompt must clearly instruct the web agent not to expose them or route user work through them.

### R2. Natural-language consultation must not automatically create reports

If the user asks exploratory questions such as "这个产品关键词怎么找", "我还不知道关键词", "这个 ASIN 可以反查哪些词", or asks for advice before issuing a command, the agent should answer in consultation mode.

In consultation mode the agent may:

- ask clarifying questions;
- explain which workflow is appropriate;
- suggest slash commands;
- outline what data would be needed;
- provide non-Sorftime, clearly-labeled general reasoning if no data workflow has been executed.

In consultation mode the agent must not:

- run workflow scripts;
- create report directories;
- claim a report is being generated;
- write product-research, keyword-research, review-analysis, category-selection, or amazon-analyse artifacts.

### R3. Explicit execution must be gated

The agent should execute report-producing workflows only when the user's intent is explicit.

Explicit execution includes:

- a valid supported slash command;
- a natural-language request that clearly says to start/run/execute/generate a report, with enough parameters for the workflow;
- a user confirmation after the agent asks whether to run the workflow.

If the user intent is ambiguous, the agent should ask for confirmation rather than running.

If the user has already clearly requested report generation in natural language, the agent should generate the appropriate report without adding a redundant confirmation step.

### R4. Keyword intent must route to keyword workflow semantics

When the user asks about product keywords, ASIN reverse keyword discovery, keyword ideas, core terms, long-tail terms, or negative keywords, the agent should treat that as keyword consultation unless execution is explicit.

If execution becomes explicit:

- ASIN reverse keyword work should map to `/keyword-research {ASIN} {site}` and `keyword-reports/`.
- Keyword-based product opportunity research should map to `/product-research "{keyword}" {site}` only when the user is asking for product/market/selection research, not merely keyword discovery.
- Report type and output directory must match the selected workflow.

### R5. Keep command validation behavior intact

Existing slash command validation and supported site handling should continue to work.

This task should not change Sorftime data semantics or report ingestion unless required to enforce the web-agent prompt/routing behavior.

## Acceptance Criteria

- [ ] Web agent prompt forbids mentioning Trellis, Superpowers planning, local development task systems, and local planning skills to browser users.
- [ ] Web agent prompt distinguishes consultation mode from execution mode.
- [ ] Natural-language keyword/ASIN consultation is instructed to ask/advise/suggest commands rather than generate reports.
- [ ] Keyword/ASIN reverse keyword intent is instructed to use keyword workflow semantics when execution is explicitly requested.
- [ ] Prompt or route tests cover that web agent instructions contain the no-internal-workflow rule.
- [ ] Prompt or route tests cover that natural-language consultation is not treated as report-generation permission.
- [ ] Existing slash-command validation tests continue to pass.
- [ ] `npm run typecheck` passes.
- [ ] Relevant unit tests pass.

## Out of Scope

- Rebuilding the full intent classifier.
- Changing generated report formats.
- Removing Trellis from local Codex development sessions.
- Removing Amazon research skills from the project.

## Open Question

- None blocking. Decision: explicit natural-language report-generation requests are allowed to execute when enough parameters are present; exploratory consultation still must not auto-generate reports.
