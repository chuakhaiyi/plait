# Vendor guidance on agent harness design (as of 2026-12-27)

Method: the Antigravity CLI search failed once (configured model not available, exit 14), so it was dropped. Used WebSearch, then fetched primary pages directly and searched their text (excerpts, not full reads). Dates are publication dates; "undated" means a living doc read 2026-12-27. "Single source" means one vendor page only, which is true of most numbers.

## Context, compaction, tool results, caching, long runs, verification, sub-agents

### Takeaway
Keep the prompt prefix byte-stable, keep tool results small and recoverable, hand state across context windows in files, give the agent a check it can run, and brief sub-agents completely.

### Cited Findings
Context and compaction
- Context is finite; aim for the smallest set of high-signal tokens. "Context rot" appears on all models. (2025-09-29) — [Anthropic](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- Three long-task levers: compaction, structured note-taking, multi-agent. Tool-result clearing is one of the safest, lightest forms of compaction. Hold lightweight identifiers (paths, queries, links) and load just in time. (2025-09-29) — [Anthropic](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- Claude API tool-result clearing (`clear_tool_uses_20250919`): examples keep 3 tool uses, `clear_at_least` 5000 input tokens, `exclude_tools`; clearing costs a cache write, so clear enough to pay for it. (undated) — [context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing)
- Claude compaction can be server-triggered, requested on demand, or your own loop; you may replace the summary prompt when the default drops something later turns need. (undated) — [compaction](https://platform.claude.com/docs/en/build-with-claude/compaction)
- OpenAI: server-side compaction via `context_management` `compact_threshold` (example 200_000), or `/responses/compact`. The compaction item is opaque/encrypted; pass it on unchanged. (undated) — [OpenAI compaction](https://developers.openai.com/api/docs/guides/compaction)
- A harness that compacts should say so in the prompt, or Claude may wrap up early near the limit. (undated) — [Claude prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices)

Tool results, descriptions, errors, tool count
- Claude Code restricts tool responses to 25,000 tokens by default. When truncating, tell the agent how to get the rest (targeted queries). Offer `response_format` concise/detailed. Errors must be specific and actionable, not codes or tracebacks. (2025-09-11) — [Writing tools](https://www.anthropic.com/engineering/writing-tools-for-agents)
- Claude Code with MCP results: warning above 10,000 tokens; default max 25,000 (`MAX_MCP_OUTPUT_TOKENS`); over the limit the result is saved to a file and replaced by a pointer; a separate 50,000-character threshold also exists; per-tool override `anthropic/maxResultSizeChars`. `isError` text over about 11,000 characters keeps first 5,000 and last 5,000. (undated) — [Claude Code MCP](https://code.claude.com/docs/en/mcp)
- Claude Code truncates server instructions and upfront tool descriptions at 4,096 characters, deferred tool descriptions at 16,384. (undated) — [Claude Code MCP](https://code.claude.com/docs/en/mcp)
- Tool descriptions are "by far the most important factor": what, when and when not, each parameter, caveats; at least 3-4 sentences. Consolidate related actions into fewer tools, namespace names, return only high-signal fields with stable identifiers. (undated) — [define tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools)
- Claude tool choice degrades beyond 30-50 tools. Tool search cuts definition tokens by over 85%, loads 3-5 tools; keep the most used non-deferred. (undated) — [tool search](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool)
- OpenAI: aim for fewer than 20 functions at turn start (soft); pass the "intern test"; move work into code. (undated) — [function calling](https://developers.openai.com/api/docs/guides/function-calling)
- OpenAI tool search: fewer than 10 functions per namespace; discovered tools are injected at the end of context to keep the cache. (undated) — [OpenAI tool search](https://developers.openai.com/api/docs/guides/tools-tool-search)
- Google: keep the active set to 10-20 tools; strong types and enums; validate calls before executing. Requiring free text before a tool call can cause `Malformed_Function_Call`. (undated) — [Gemini function calling](https://ai.google.dev/gemini-api/docs/function-calling)

Prompt caching order
- Claude: prefix order is tools, system, messages; a change invalidates that level and all after. Up to 4 breakpoints, 20-block lookback. Write 1.25x (5 min) or 2x (1 h); read 0.1x (0.05x for some newer models). (undated) — [prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- Codex keeps the old prompt an exact prefix of the new one; changing tools mid-conversation causes a miss. Static first, variable last. (2026-01-23) — [Unrolling the Codex agent loop](https://openai.com/index/unrolling-the-codex-agent-loop/)
- OpenAI: cache needs the whole rendered prefix identical; cached input discounted up to 95%. (undated) — [OpenAI caching](https://developers.openai.com/api/docs/guides/prompt-caching)
- Gemini: implicit caching matches prefixes; 95% off on Gemini 4, up to 90% on 3 and 2.5; all Gemini 4 models are implicit-only; a warning announces cache-write changes from 2027-01-12 (details not read). (undated) — [Gemini caching](https://ai.google.dev/gemini-api/docs/caching)
- `claude -p --exclude-dynamic-system-prompt-sections` moves per-user context out of the system prompt to improve cache reuse. (undated) — [CLI reference](https://code.claude.com/docs/en/cli-reference)

Long-running work and progress files
- Initializer session writes `init.sh`, a progress file and an initial git commit; later sessions do one feature at a time, leave a clean committed state and a summary. Feature list is JSON and agents may only flip `passes`. Failures fixed: doing too much at once, declaring the whole job done early, marking features done without end-to-end testing. (2025-11-26) — [Effective harnesses](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)
- AGENTS.md of about 100 lines as a map into `docs/`; one giant file failed. Enforce rules with linters and CI; a recurring agent cleans stale docs. (2026-02-11, single source) — [OpenAI harness engineering](https://openai.com/index/harness-engineering/)
- 16 parallel agents, nearly 2,000 sessions, $20,000: the verifier must be nearly perfect; test output a few lines with details logged to files; agents cannot tell time; add CI so new work does not break old. (2026-02-05) — [C compiler](https://www.anthropic.com/engineering/building-c-compiler)

Verification and evaluator/generator
- Agents praise their own work; a separate evaluator is a strong lever but is lenient until tuned. Evaluator exercised the live app (Playwright), graded against agreed criteria, with few-shot calibration. Agents communicated by files. (2026-03-24) — [Harness design](https://www.anthropic.com/engineering/harness-design-long-running-apps)
- The evaluator is worth its cost only when the task is beyond what the model does reliably alone. Example run: 3 h 50 min, $124.70, QA rounds $3-4 each, and QA still caught stubbed features. (2026-03-24, single source) — same URL
- Give Claude a check it can run; hooks enforce, instructions only advise. (undated) — [best practices](https://code.claude.com/docs/en/best-practices)

Sub-agent briefs
- Each sub-agent needs an objective, output format, tool/source guidance, clear boundaries. Effort scale: fact-finding 1 agent, 3-10 calls; comparisons 2-4 agents, 10-15 calls each; complex research 10+. Lead starts 3-5 in parallel. Agents use about 4x chat tokens, multi-agent about 15x. Opus lead plus Sonnet workers beat single Opus by 90.2% on an internal research eval. (2025-06-13) — [multi-agent research](https://www.anthropic.com/engineering/multi-agent-research-system)
- Sub-agents return a distilled summary, often 1,000-2,000 tokens. (2025-09-29) — [context engineering](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)
- For unattended tasks define how to verify, require asking before substituting a different result, and finish unblocked parts, reporting the rest. (undated) — [GPT-6.3 guide](https://developers.openai.com/api/docs/guides/latest-model)

Memory
- Anthropic describes "dreaming": offline reorganization of memory between sessions that corrects mistakes and shapes what preloads. (2026-11-06; only the opening was read) — [components of agent memory](https://www.anthropic.com/research/components-of-agent-memory)

### Inferences
- For the own tool loop: assemble tools, system, history in a fixed order, never reorder or add tools mid-session, put date and per-turn data last.
- A host cannot compact inside a vendor agent's loop except through that vendor's call; for OpenAI-compatible models it must do clearing and summarizing itself.
- One spill-to-file path with a pointer serves every oversized result.

### Gaps
- No vendor number for the best compaction trigger percentage.
- No Google long-running or multi-agent harness guidance was read.

## Recommendations dropped or reversed

### Takeaway
Scaffolding that compensated for older models (context resets, sprint splitting, shouting in prompts, forced verification, "be brief") is now neutral or harmful; re-test each part per model.

### Cited Findings
- Context resets added for Sonnet 4.5 "context anxiety" were unnecessary on Opus 4.5. Harness parts encode assumptions about model limits and need frequent re-testing. (2026-04-08) — [Managed Agents](https://www.anthropic.com/engineering/managed-agents)
- On Opus 4.6 the sprint construct was removed and per-sprint grading became one final QA pass; planner and evaluator stayed. Removing many parts at once failed; remove one at a time. (2026-03-24) — [Harness design](https://www.anthropic.com/engineering/harness-design-long-running-apps)
- "CRITICAL: You MUST use this tool" now over-triggers; "If in doubt, use [tool]" too. Use normal wording; lower effort as fallback. (undated) — [prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices)
- For newest Claude models, explicit verification instructions can cause over-verification, adding tokens and latency. (undated) — same URL
- OpenAI GPT-6.3: remove broad formatting and coding-style instructions one at a time and compare on the same tasks. (undated) — [GPT-6.3 guide](https://developers.openai.com/api/docs/guides/latest-model)
- Claude Code post-mortem (2026-04-23): lowering default effort high to medium was "the wrong tradeoff" (reverted 04-07); a bug that cleared older thinking every turn after idle made the model forgetful; a system-prompt line to reduce verbosity hurt coding quality (reverted 04-20). — [post-mortem](https://www.anthropic.com/engineering/april-23-postmortem)
- MCP 2026-07-28 removed the `initialize` handshake, `ping`, `logging/setLevel`; server-to-client requests replaced by `input_required` results; tasks moved to an extension. — [MCP changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- Codex app-server removed `thread/rollback` (use `thread/revert`). (undated) — [app-server README](https://github.com/openai/codex/blob/main/codex-rs/app-server/README.md)

### Inferences
- "Tension": OpenAI and Claude Code docs still want a runnable check; what is dropped is prompt text nagging to verify, not the check itself.
- Older Anthropic pages recommend initializer/feature-list scaffolding; newer ones show parts of it becoming optional. Keep the progress file, make decomposition conditional.

### Gaps
- No explicit OpenAI or Google "we reversed this" engineering statement found.

## What hosts should use in Codex app-server, Claude Code, Antigravity, ACP

### Takeaway
All four expose resume and structured events; only some expose mid-turn steering. Use each native facility instead of emulating it.

### Cited Findings
Codex app-server — [docs](https://developers.openai.com/codex/app-server), [README](https://github.com/openai/codex/blob/main/codex-rs/app-server/README.md) (undated)
- `thread/start`, `thread/resume`, `thread/fork` (optionally to a turn, or `ephemeral: true`), `thread/revert`.
- `turn/steer` appends input to the running turn; needs `expectedTurnId`; no model/cwd/sandbox/`outputSchema` override. `turn/interrupt`.
- `turn/start` takes `model`, `effort`, `summary`, `outputSchema` (current turn only).
- `thread/compact/start` returns at once; progress via turn/item events.
- `thread/tokenUsage/updated`, `hook/started`, `hook/completed`, `turn/plan/updated`, `turn/diff/updated`; item events are the source of truth.
- Errors: `codexErrorInfo` such as `contextWindowExceeded`, `usageLimitExceeded`, `unauthorized`; `willRetry` true means the turn stays active. JSON-RPC `-32001` overload: retry with exponential backoff and jitter.

Claude Code headless — [headless](https://code.claude.com/docs/en/headless), [CLI](https://code.claude.com/docs/en/cli-reference), [sessions](https://code.claude.com/docs/en/agent-sdk/sessions), [streaming input](https://code.claude.com/docs/en/agent-sdk/streaming-vs-single-mode), [hooks](https://code.claude.com/docs/en/hooks) (undated)
- `--input-format stream-json --output-format stream-json --verbose --include-partial-messages`; `--resume`, `--fork-session`, `--json-schema`, `--effort low|medium|high|xhigh|max`, `--max-budget-usd`, `--append-system-prompt`, `--autocompact`, `--include-hook-events`.
- `system/api_retry` events carry attempt, max_retries, retry_delay_ms and an error category (rate_limit, overloaded, billing_error, authentication_failed, ...).
- Agent SDK streaming input keeps a session open for further messages and `interrupt()`.
- Hooks include PreCompact, PostCompact, SubagentStart/Stop, Stop, StopFailure, Interrupt.
- `-p` without `--bare` runs project hooks and `.mcp.json` servers even in an untrusted folder, with no trust dialog. `--bare` skips them (and CLAUDE.md, memory); the page's bare example uses an API key, not a subscription login.

Antigravity CLI — [headless](https://antigravity.google/docs/cli/headless/), [MCP](https://antigravity.google/docs/mcp/), [hooks](https://antigravity.google/docs/hooks/), [ACP](https://antigravity.google/docs/ide/extensions/acp/) (undated)
- `--output-format json|stream-json`, `--input-format stream-json` (multi-turn in one process), `--json-schema` (on Windows pass a file path), `--continue`, `--conversation <id>`. Result has `status`, `usage` (input, output, thinking, cache_read, total), `num_turns`. Diagnostics go to stderr.
- MCP tools are lazy-loaded by default; `eager` flag exists; `timeoutSeconds` defaults to 180 per tool call (300 to connect), negative disables.
- Docs list an ACP extension, and compaction via `/compact`.

ACP — [prompt turn](https://agentclientprotocol.com/protocol/v1/prompt-turn), [session setup](https://agentclientprotocol.com/protocol/v1/session-setup), [config options](https://agentclientprotocol.com/protocol/v1/session-config-options) (undated)
- `session/load` (replays history) and `session/resume` (no replay), gated by capabilities; `session/cancel`; prompt ends with `stopReason`; `usage_update` gives `used`, `size`, optional cost; config options cover mode, model, thought level.

### Inferences
- Steering: use `turn/steer` on Codex; on Claude send a streamed input message or interrupt; on Antigravity queue for the next turn.
- A UI context meter can be fed by Codex token usage, ACP `usage_update`, or Antigravity `usage`.

### Gaps
- Whether Claude Code stdin messages are injected mid-turn or queued was not confirmed. No Antigravity mid-turn steer, effort flag or exit-code table was confirmed. Claude result-event context-window fields were not verified.

## MCP guidance for the exposed server

### Takeaway
Few, well-described, deterministically ordered tools; actionable `isError` results; progress on slow calls; explicit timeouts per host.

### Cited Findings
- Execution errors go in the result with `isError: true`; optional `outputSchema`, and `structuredContent` SHOULD also be serialized in a text block. Return tools in deterministic order (helps cache). `tools/list` carries `ttlMs` and `cacheScope`. (2026-07-28) — [tools spec](https://modelcontextprotocol.io/specification/2026-07-28/server/tools)
- Progress: client sends a unique `progressToken`; both sides SHOULD rate-limit; stop after completion. (2026-07-28) — [progress](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/progress)
- Cancellation: stdio uses `notifications/cancelled`; over streamable HTTP closing the stream cancels; set timeouts on all requests. (2026-07-28) — [cancellation](https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/cancellation)
- Ask-user style input uses `InputRequiredResult`; see changelog. (2026-07-28) — [changelog](https://modelcontextprotocol.io/specification/2026-07-28/changelog)
- Hosts should switch to progressive discovery once definitions pass a threshold such as 1%-5% of context; also programmatic tool calling for large intermediates. (2026-07-28 docs) — [client best practices](https://modelcontextprotocol.io/docs/2026-07-28/develop/clients/client-best-practices)
- Code execution over MCP cut one example from 150,000 to 2,000 tokens (2025-11, seen via search summary only) — [code execution with MCP](https://www.anthropic.com/engineering/code-execution-with-mcp)
- Claude Code: idle MCP call with no response or progress fails after 30 min on stdio, 5 min on HTTP; wall clock about 28 h unless set. (undated) — [Claude Code MCP](https://code.claude.com/docs/en/mcp)
- Add server instructions saying what the server does and when to search for its tools. (undated) — same URL

### Inferences
- Ask-another-AI, team-run and ask-user will exceed Antigravity's 180 s default unless its config raises `timeoutSeconds`; send progress for the Claude idle timer. Whether Antigravity resets its timer on progress is unknown.
- Existing CLIs may still speak the older handshake; support both protocol versions.

### Gaps
- MCP spec gives no result-size limit; limits are host-specific. Codex MCP timeout and output limits were not checked.

## Top 10 rules for this harness
Ranking is my judgement of evidence strength and expected effect.

1. Cap every tool result (about 25k tokens), spill the rest to a file and say how to fetch it. https://code.claude.com/docs/en/mcp
2. Set per-host MCP timeouts and send progress (Antigravity 180 s default; Claude idle 30 min stdio / 5 min HTTP). https://antigravity.google/docs/mcp/
3. Keep the prefix stable: fixed tool order, no mid-session tool or system changes, volatile data last. https://platform.claude.com/docs/en/build-with-claude/prompt-caching (2026-01-23 corroboration: https://openai.com/index/unrolling-the-codex-agent-loop/)
4. Write tools for the model: few, namespaced, 3-4+ sentences each, actionable errors. https://www.anthropic.com/engineering/writing-tools-for-agents (2025-09-11)
5. Require a runnable check and record its result; use a separate evaluator only for work near the model's limit. https://www.anthropic.com/engineering/harness-design-long-running-apps (2026-03-24)
6. Own loop: clear old tool results, then compact with a custom summary; tell the model compaction happens. https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents (2025-09-29)
7. Sub-agent brief = objective, output format, tools/sources, boundaries, effort budget; return 1-2k tokens; parallel 3-5. https://www.anthropic.com/engineering/multi-agent-research-system (2025-06-13)
8. Use native host features: Codex `turn/steer`, resume/fork/compact, `outputSchema`, usage events, `codexErrorInfo`, `-32001` backoff. https://developers.openai.com/codex/app-server
9. Persist state outside context (progress file, JSON task list, git commit) and hand off with it. https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents (2025-11-26)
10. Treat harness parts as removable per model: no all-caps mandates, no blanket brevity or effort cuts; test one change at a time. https://www.anthropic.com/engineering/april-23-postmortem (2026-04-23)

Security note (outside ranking): `claude -p` without `--bare` runs a folder's hooks and MCP servers with no trust prompt. https://code.claude.com/docs/en/headless
