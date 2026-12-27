# Token cost, routing and cross-model handoff in a multi-vendor agent harness (as of 27 December 2026)

Method: the Antigravity CLI first pass was tried once and failed (the wrapper's default model, "Gemini 4 Hydrogen (High)", was reported as not recognised on this plan), so it was not used again. All research used WebSearch plus direct download of the pages. Every page without a stated date was read on 27 December 2026. "Single source" marks a claim found in one place only. Preprints are not peer reviewed. Items under "Inferences" are this researcher's reasoning, not source claims.

## 1. Prompt caching: what breaks it, lifetimes, minimum sizes, resume cost

### Takeaway
All three vendors cache by exact prefix, so a host should keep the model, tools, system text and earlier messages unchanged and only append. A model switch or a cold resume re-reads the whole history at full price.

### Cited Findings
Anthropic API
- Cache order is tools, system, messages; a change invalidates that level and everything after it. Changing tool definitions invalidates everything. Web search or citations toggles and speed changes invalidate system and messages. tool_choice and image changes invalidate messages. Effort and thinking changes are model-specific — [Anthropic prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- Writes cost 1.25x input (5-minute TTL) or 2x (1-hour); reads cost 0.1x, with per-model exceptions in the pricing table. The lookback window is 20 blocks. Cache hits are not deducted from API rate limits — same page.
- Minimum cacheable prompt: 512 tokens (Fable 5.x, Opus 5/5.5/5.6, Sonnet 5.5/5.6, Haiku 5.5), 1,024 (Sonnet 5, Sonnet 4.6, Opus 4.8), 2,048 (Opus 4.7), 4,096 (Opus 4.6/4.5, Haiku 4.5) — same page.
- A timestamp inside the prefix means a fresh cache write on every request and never a read — same page.

Claude Code (the program the harness starts)
- Keeps the cache: editing repository files, editing CLAUDE.md mid-session, permission mode, output style, invoking skills, rewind, spawning a subagent. Breaks it: model switch (including `opusplan` plan-mode toggles, model fallback, skills that set a model), effort change on older models, fast mode toggle, compaction, upgrade, and MCP or deny-rule changes when tools are loaded upfront — [Claude Code prompt caching](https://code.claude.com/docs/en/prompt-caching)
- On Fable 5.1+, Opus 5.5+, Sonnet 5.5+ and Haiku 5.5 with a subscription or API key, an effort change keeps the cache — same page.
- With tool search (default on supported models) the tool list from the first request is kept, so MCP servers connecting or disconnecting do not disturb the cache — same page.
- TTL: on a subscription within included usage, the main conversation (including `-p` and Agent SDK turns) gets 1 hour; subagents, forks and compaction get 5 minutes. On usage credits or an API key the default is 5 minutes. `promptCacheTtl` / `CLAUDE_CODE_PROMPT_CACHE_TTL` override — same page.
- Resume reads from cache whatever prefix is unchanged and still within TTL. `/compact` after the TTL expired reprocesses the history as uncached input. A resumed conversation keeps the system prompt it started with by default — same page.
- The cache is effectively scoped to one machine and directory; the system prompt embeds paths and the first message carries platform details and a git status snapshot — same page. `--exclude-dynamic-system-prompt-sections` moves per-user context out of the system prompt, and only applies with the default system prompt — [CLI reference](https://code.claude.com/docs/en/cli-reference)

OpenAI API and Codex
- GPT-5.6 and later: minimum 1,024 tokens; writes cost 1.25x input for the default 30-minute lifetime (a 12-hour option costs 2.5x in the Responses API); reads discounted up to 95%; compaction can prevent reuse from the first changed token — [OpenAI prompt caching](https://developers.openai.com/api/docs/guides/prompt-caching)
- On the OpenAI API, cached tokens still count toward tokens-per-minute limits (unlike Anthropic) — same page.
- Codex cache misses are caused by changing tools mid-conversation, changing model, or changing sandbox configuration, approval mode or working directory. Codex appends a new message for the latter rather than editing earlier ones. An inconsistent MCP tool order caused misses — [OpenAI, "Unrolling the Codex agent loop", 23 January 2026](https://openai.com/index/unrolling-the-codex-agent-loop/)

Google Gemini API
- Gemini 4 models: implicit caching only, 4,096-token minimum, 95% read discount; Gemini 3 and 2.5 up to 90%. From 12 January 2027 cache writes on Gemini 4 cost 1.25x base input, with a default minimum 5-minute TTL — [Gemini caching](https://ai.google.dev/gemini-api/docs/caching)

### Inferences
- A host should fix model, tool set, MCP set, system additions, sandbox, approval mode and cwd at session start for each vendor, put changing data (time, git state, limits) in the newest user message, and serialise tools in a stable order in its own loop.
- When the person returns after more than an hour, a large Claude session costs a full re-read either way. Offering a fresh session with a brief is then cheaper than resume, at some loss of detail.
- Each handoff to another vendor is a cold start for that vendor, so frequent ping-pong between vendors is the most expensive pattern.

### Gaps
- No documentation found for Antigravity CLI cache behaviour, TTL or what breaks it.
- Whether a Codex effort change breaks the cache on current models is not stated in the pages read (the API says it can, with a "configuration update" way to avoid it).

## 2. Tool definitions, MCP and large results

### Takeaway
Deferred tool loading and keeping large results out of context are the two measured wins; vendor agent programs already do much of this, so the gain is mainly in the harness's own loop.

### Cited Findings
- A five-server setup with 58 tools used about 55K tokens before work started. Tool Search Tool: about 77K to 8.7K tokens of context (85% less definitions), and accuracy on large tool libraries rose (Opus 4: 49% to 74%). Recommended above 10K tokens of definitions or 10+ tools; less useful under 10 tools; adds a search step — [Anthropic, advanced tool use, 24 November 2025](https://www.anthropic.com/engineering/advanced-tool-use) (vendor self-measurement)
- Programmatic tool calling: 43,588 to 27,297 tokens (37% less) on complex research tasks — same page.
- Code execution with MCP: one example workflow from 150,000 to 2,000 tokens (98.7%) — [Anthropic, 4 November 2025](https://www.anthropic.com/engineering/code-execution-with-mcp). This is an illustrative example, not a benchmark.
- Cursor A/B test: exposing only tool names and reading descriptions from files cut total agent tokens 46.9% in runs that called an MCP tool (significant, high variance). Cursor also writes long tool responses to files — [Cursor, 6 January 2026](https://cursor.com/blog/dynamic-context-discovery)
- Claude Code: MCP output warning at 10,000 tokens, default maximum 25,000 (`MAX_MCP_OUTPUT_TOKENS`); successful text results over 50,000 characters are saved to a file — [Claude Code MCP](https://code.claude.com/docs/en/mcp)
- Claude Code flags that shrink the tool surface: `--tools`, `--strict-mcp-config` — [CLI reference](https://code.claude.com/docs/en/cli-reference)
- A hook can filter output before Claude sees it, for example only ERROR lines of a 10,000-line log — [Claude Code costs](https://code.claude.com/docs/en/costs)
- Codex has a `tool_output_token_limit` config key — [Codex config reference](https://developers.openai.com/codex/config-reference)

### Inferences
- In the own loop: cap every result (for example 2,000 to 8,000 tokens), write the full text to a file, return head, tail, size and path, and give a read-range/grep tool. The cap value is a suggestion; no source measured an optimum. Quality risk is that the model misses a middle section and does not look; the preview must say it was truncated.
- For local models with small context windows deferred loading matters more, but weak models may fail to search for a tool. Keep the core file/shell tools always loaded.
- Passing many MCP servers into each vendor program multiplies definition cost wherever that program does not defer tools.

### Gaps
- No controlled measurement found of file spill with preview versus full result on solve rate.
- Antigravity CLI tool limits not documented in anything read.

## 3. Compact, clear old results, or start fresh

### Takeaway
Masking old tool results is about as good as LLM summaries and cheaper on coding tasks; summaries silently drop constraints, so constraints must be kept verbatim outside them.

### Cited Findings
- SWE-bench Verified study: observation masking (window of 10 turns) and LLM summaries each roughly halve cost versus no management. With Qwen3-Coder 480B masking was 52% cheaper than raw and solved 2.6% more. A hybrid cut a further 7% versus masking and 11% versus summaries. Effects vary by model (Qwen3-32B: masking -50.9% cost, solve 17.0% to 15.0%, within error) — [Lindenbauer et al., v3, 27 October 2025](https://arxiv.org/html/2508.21433v3)
- Server-side tool-result clearing invalidates the cached prefix at the clear point; use `clear_at_least` so each clear is worth the rewrite — [Anthropic context editing](https://platform.claude.com/docs/en/build-with-claude/context-editing)
- Claude Code's compaction request reuses the warm cache; after a cold resume it is at its most expensive. Compact at a natural break; rewind reuses an already cached prefix — [Claude Code prompt caching](https://code.claude.com/docs/en/prompt-caching)
- Side constraints: compactors kept 17% on average; in an inbox test the agent deleted mail without approval in 30/100 sessions after compaction versus 0 before. Keeping constraints separately and appending them gave over 90% retention — [Wang et al., July/October 2026](https://arxiv.org/abs/2608.11242)
- Violations rose from 0% to 30% after compaction (59% for some models); pinning constraints restored 0% in that benchmark — [Governance Decay, June 2026](https://arxiv.org/abs/2606.22528)
- With frontier models on three long-horizon benchmarks no compaction method beat default self-summarisation, and methods discarding more cost some models up to 20 points. The first compaction drops about a third of anti-cheating rules; how-to-work and do-not-touch instructions are dropped about 6 times more than what-to-build — [October 2026](https://arxiv.org/abs/2610.31778)
- What is kept of the agent's own earlier words and actions affects whether it continues the same plan after compaction (small study, 35 runs per arm) — [November 2026](https://arxiv.org/abs/2611.38421), single source.

### Inferences
- "Masking equals summaries" (2025, SWE-agent, mostly open models) and "discarding more costs up to 20 points" (2026, frontier models, long horizon) are not strictly contradictory but pull in different directions. Mask only tool outputs, keep the model's own messages and actions, and clear in large batches to limit cache rewrites.
- Leave vendor agents' own compaction on. The host's job there is to re-send pinned constraints after a compaction event and to prefer a fresh session between unrelated tasks.

### Gaps
- No measured rule found for the best compaction threshold on subscription plans. The October 2026 paper found the threshold did not measurably matter for 1M-context models.

## 4. What a cross-model handoff should contain

### Takeaway
Any carried context beats repository-only takeover by a wide margin in tokens. Raw trace solves slightly more than notes; notes are cheaper in tokens. Direction matters: keep the trace when moving strong to cheap, reduce it when escalating cheap to strong.

### Cited Findings
- Handoff Debt (181 handoff points, 2,172 takeover runs; SWE-bench Verified; open successor models): versus repository only, raw trace cut median agent events 57-59% and summary or structured notes 20-46%; prompt tokens fell 42-63% across context views. Qwen to Qwen: repo only 46.4% solved / 1.63M tokens; raw 52.5% / 811k; summary 51.4% / 602k; structured 50.8% / 660k. Qwen to Gemma: 42.5% / 49.2% / 44.2% / 43.6% — [KC and Budathoki, v2, 30 August 2026](https://arxiv.org/html/2606.02875)
- In that study the structured note fills changed source files, non-source artifacts, latest source change, latest validation command and handoff state deterministically from logs; the predecessor model fills the rest (1,600-token cap). Note generation cost is not counted in the reported savings — same source.
- Handoff Tax (58,000 runs; Claude Haiku 4.5/Opus 4.7 and GPT-5.6 Luna/Sol): full-trajectory escalation recovers under half the quality gap (47% Claude, 36% GPT) at 4.0x and 6.1x the cheap-only cost; for Claude it cost $1.61 versus $0.72 for starting strong. Dropping the trajectory but keeping the working tree raised recovery to 64% and 84%, still with negative cost retention. Compaction by the cheap model raised Claude recovery to 60% — [Ganz et al., 25 August 2026](https://arxiv.org/html/2608.24358v1)
- Same paper, downshift: passing the full trajectory works (Claude pass rate 54.6% to 65.6%, cost $0.41 to $0.51); dropping it hurts (Claude 28% versus 50% gap recovery; GPT 53% versus 79%); compaction was 56% (Claude) and 72-75% (GPT).
- Writing the history to a .jsonl file the receiver can inspect ("logfile transfer") generally matched or beat in-context transfer on accuracy for cheap-to-strong handoffs at much lower cost; results for strong-to-cheap were mixed by source model — [AgentBaton, 25 October 2026](https://arxiv.org/html/2610.35959v1)
- A preregistered study of parallel delegation briefs found structured and brief interfaces helped on some task sets and reversed on others, and a single context was never dominated on conformance and cost. Large early effects were partly caused by empty summaries and truncation — [arXiv 2612.04274](https://arxiv.org/pdf/2612.04274)

### Inferences
- A brief can be built with no model call from what the harness already records: the person's requests verbatim, pinned constraints verbatim, plan or todo state, changed files with diff stat, last validation command and its exit status, failed commands with their last error lines, the predecessor's last message, and the path of the full transcript. The studies measured model-written free-text fields, so a fully deterministic brief is untested. Its likely weak spot is "why" and rejected approaches. Cheap fix: ask the outgoing model for a few lines while its cache is warm and it still has quota.
- At a limit hit the outgoing model cannot be asked, so the deterministic brief is the required path.
- Verify the brief is not empty or truncated before sending (the preregistered study's artifact).
- Always carry the working tree; it is free.

### Gaps
- No study of handoff across Claude, Codex and Gemini agent programs specifically; most evidence is same-family pairs or open models.
- No ablation of individual brief fields.

## 5. Model and effort routing

### Takeaway
The measured win is one well-timed handoff from strong to cheap after a runnable artifact and feedback exist, or a cheap executor with a strong advisor. Escalating by handing a failed cheap trajectory to a strong model is weak. Under subscriptions the model choice changes the allowance by up to about 20x.

### Cited Findings
- AgentBaton: across 11 model pairs and two benchmarks, a learned one-time capable-to-efficient handoff cut API cost 65.9% on average while largely preserving accuracy. Prompting the capable model to hand off was unreliable (one never did; one did 6 of 113 times; GPT-5.6 Sol always did, cost $3.75 versus $5.32). Readiness signs: a runnable artifact exists, execution feedback has been received, remaining work is focused — [AgentBaton](https://arxiv.org/html/2610.35959v1)
- Advisor pattern: Sonnet with Opus advisor +2.7 points on SWE-bench Multilingual at 11.9% lower cost per task; Haiku with Opus advisor scored 41.2% on BrowseComp versus 19.7% solo, and trailed Sonnet solo by 29% in score at 85% lower cost — [Anthropic, the advisor strategy](https://claude.com/blog/the-advisor-strategy) (vendor, April 2026 per search result)
- Claude limits: a five-hour session limit and weekly limits; usage depends on conversation length, features, model and effort; some plans have a separate Fable weekly limit — [Claude help, usage and length limits](https://support.claude.com/en/articles/11647753-how-do-usage-and-length-limits-work)
- Codex credits per 1M tokens (input / cached / output): GPT-6 Luna 2.5 / 0.25 / 12.5; GPT-6.1 Terra 25 / 1.25 / 125; GPT-6.2 Sol and 6.1 Sol 50 / 2.5 / 250; GPT-6.2 and 6.3 Astra 200 / 10 / 1,000 — [Codex rate card](https://help.openai.com/en/articles/20001106)
- Codex local messages per five hours on Plus: Luna 350-3,000; 6.2 Sol 17-180; 6.1 Terra 35-285; 6.3 Astra 18-150; Pro currently has no five-hour limit; weekly limits may apply — [Codex pricing](https://learn.chatgpt.com/docs/pricing)
- Claude Code subagents can be set to Haiku for simple tasks — [Claude Code costs](https://code.claude.com/docs/en/costs). A subagent has its own cache and leaves the parent's intact — [prompt caching](https://code.claude.com/docs/en/prompt-caching)

### Inferences
- Route at session or subagent start, not per turn: per-turn switching loses the cache and, per AgentBaton, adds recovery overhead.
- On a cheap-model failure, restart the strong model with the goal, constraints, working tree and a short note of what failed, not the whole trajectory.
- Under subscriptions, optimise remaining allowance and reset time per vendor, not dollars.
- AgentBaton's result needs a trained detector. A host can approximate with a rule (first test run completed) but that rule is unmeasured.

### Gaps
- No published weighting of models, effort levels or cached reads against Claude or Antigravity plan limits.
- No measured data on planner/worker splits across different vendors.

## 6. Counting and estimating tokens honestly

### Takeaway
Report each vendor's own returned usage and limit percentages. Do not convert between vendors, and do not claim to know how subscription limits weigh cached reads, except where Codex publishes it.

### Cited Findings
- Anthropic token counting is free with its own rate limit and is an estimate; Claude 4.7 and later tokenizers give about 30% more tokens for the same text than earlier models — [token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting)
- Anthropic usage fields: `input_tokens` is only the part after the last cache breakpoint; add `cache_creation_input_tokens` and `cache_read_input_tokens` — [prompt caching](https://platform.claude.com/docs/en/build-with-claude/prompt-caching)
- Gemini: about 4 characters per token; `count_tokens`; usage reports cached and thought tokens — [Gemini tokens](https://ai.google.dev/gemini-api/docs/tokens)
- Codex app-server emits `thread/tokenUsage/updated`, `account/rateLimits/updated` and has `account/rateLimits/read` (usedPercent, window length, reset time) — [Codex app-server](https://developers.openai.com/codex/app-server)
- Codex cached input is charged at 1/10 to 1/20 of input in credits — [rate card](https://help.openai.com/en/articles/20001106)
- Antigravity: Pro quota refreshes every 5 hours up to a weekly limit; consumption correlates with work per prompt and limits may change; no token weights published — [Antigravity plans](https://antigravity.google/docs/plans)
- Claude help says cached project content counts less against limits; nothing found states a weight for Claude Code cache reads — [usage best practices](https://support.claude.com/en/articles/9797557)

### Inferences
- A meter should show input, cache write, cache read, output per vendor, plus the vendor's limit percentage where available, and label local estimates as estimates.

### Gaps
- Whether Claude subscription limits count cache reads at 0.1x is unknown (community suspicions only).
- No machine-readable usage source for Antigravity CLI confirmed. Forum users report limits not visible in `/usage`; not verified.

## Do this
Ranked by expected tokens (or plan allowance) saved per unit of work. Ranking is an inference; savings figures are from the sources and do not add up.

1. Freeze each vendor session's prefix: model, tools, MCP set, system additions, sandbox, approval mode, cwd; stable tool order; no timestamps or live status in the system text. Saving: reads at 0.05-0.1x instead of full input. Risk: none for quality; settings changes wait for a new session. [source](https://openai.com/index/unrolling-the-codex-agent-loop/)
2. Pick a cheap model for simple tasks and subagents at start, not mid-session. Saving: up to 20x in Codex credits (Luna versus 6.2 Sol). Risk: high if the task is misjudged; let the person override. [source](https://help.openai.com/en/articles/20001106)
3. Own loop: cap tool results, spill to a file, return a preview and path. Saving: no direct measurement; large on logs and dumps. Risk: missed content; low with a clear truncation note. [source](https://cursor.com/blog/dynamic-context-discovery)
4. Build handoff briefs from harness records with no model call, plus the transcript file path. Saving: 57-63% prompt tokens versus repository-only takeover (model-assisted notes; deterministic-only untested). Risk: lost rationale; raw trace solved 1-6 points more. [source](https://arxiv.org/html/2606.02875)
5. Pin the person's constraints verbatim and re-send them after every compaction and handoff. Saving: about none. Quality gain: violations 30% to 0% in one benchmark. [source](https://arxiv.org/abs/2606.22528)
6. Own loop: mask old tool results in large batches, keep the model's messages; summarise only when still too big. Saving: about 50% cost. Risk: small, model-dependent; each clear rewrites cache. [source](https://arxiv.org/html/2508.21433v3)
7. Own loop: defer tool definitions when they pass about 10K tokens. Saving: 46.9% total tokens in MCP-using runs; 85% of definition tokens. Risk: extra turn; weak local models may not search. [source](https://cursor.com/blog/dynamic-context-discovery)
8. Do not ping-pong between vendors, and escalate by restarting with a short brief. Saving: in the Claude pair, restart cost $0.90 versus $1.61 for raw escalation and solved more. Risk: repeats some discovery. [source](https://arxiv.org/html/2608.24358v1)
9. Offer plan-with-strong, execute-with-cheap once a runnable artifact and test feedback exist. Saving: 65.9% API cost (learned detector). Risk: the hand-written trigger is unmeasured. [source](https://arxiv.org/html/2610.35959v1)
10. On return after the cache TTL (Claude subscription main session: 1 hour), offer a fresh session with a brief instead of resuming a large one. Saving: most of the old history. Risk: lost detail; transcript path mitigates. [source](https://code.claude.com/docs/en/prompt-caching)
11. Show vendor-reported usage and limit percentages; never a cross-vendor token total as if comparable. Saving: indirect. Risk: none. [source](https://developers.openai.com/codex/app-server)
