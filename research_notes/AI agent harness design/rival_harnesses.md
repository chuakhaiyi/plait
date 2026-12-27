# Rival AI agent harnesses: mechanics, complaints, openings

Researched 2026-12-27. Methods: `agy-delegate` was tried once, failed (`MODEL_UNAVAILABLE`, model not on plan) and was not used again. Used: WebSearch (result text is a model summary, so treated as secondary), direct fetch of docs pages (pattern-matched extracts, not full reads), and read-only `gh api`. Issue reaction (+1) and comment counts were read on 2026-12-27. "Title-search total" counts all issues, open and closed, matching the words in the title; it is a rough volume signal, not a deduplicated count.

## Key question 1: How do the harnesses handle context, handoff, sub-agents, verification, permissions, checkpoints, queue/steer, cost, routing?

### Takeaway
Auto-compaction, queue plus steer, sub-agents and checkpoints are now standard in the leaders. The weak points are what checkpoints fail to capture, steering through third-party hosts, and visibility of quota.

### Cited Findings
Context and handoff
- Amp dropped its "Handoff" feature (new thread instead of compaction) on 2026-05-06 and went "compaction-first", auto-compacting at 90% full; reason: compaction made handoff obsolete — [Amp, Rebuilt](https://ampcode.com/news/neo)
- Goose auto-compacts at 80% of the limit or 225,000 tokens, with backup "context strategies" if still over — [Goose docs](https://goose-docs.ai/docs/guides/sessions/smart-context-management)
- Codex exposes `model_auto_compact_token_limit`; app-server offers `thread/compact/start` and `thread/tokenUsage/updated` — [OpenAI docs](https://learn.chatgpt.com/docs/llms-full.txt)
- A user reports Antigravity CLI compacts at about 140k-150k tokens with no off switch (single user report, open, +43) — [agy #878](https://github.com/google-antigravity/antigravity-cli/issues/878)

Queue and steer
- Claude Code: Enter queues; a message queued during tool calls is passed in when those calls finish, within the same turn — [interactive mode](https://code.claude.com/docs/en/interactive-mode.md)
- Codex CLI: Enter injects into the current turn, Tab queues for the next; app-server has `turn/steer` and `turn/interrupt` — [OpenAI docs](https://learn.chatgpt.com/docs/llms-full.txt)
- Cursor: queued messages wait for the task to finish; "send now" steers at the next tool call — [Cursor docs](https://cursor.com/docs/agent/overview.md)
- Zed: steering works only for Zed's own agent "since Zed can't detect turn boundaries for external agents" — [Zed agent panel](https://zed.dev/docs/ai/agent-panel.md)
- Claude Agent SDK streaming-input mode lets a host send further messages and interrupt — [SDK docs](https://code.claude.com/docs/en/agent-sdk/streaming-vs-single-mode.md)

Sub-agents and verification
- Claude agent teams are experimental; docs say two teammates editing the same file leads to overwrites and tell the user to split file ownership; exiting and resuming leaves in-process teammates stopped — [agent teams](https://code.claude.com/docs/en/agent-teams.md)
- Claude Code `/goal` has a separate fresh model check the completion condition after each turn — [goal](https://code.claude.com/docs/en/goal.md)
- Codex docs say sub-agent workflows consume more tokens than comparable single-agent runs — [OpenAI docs](https://learn.chatgpt.com/docs/llms-full.txt)

Permissions
- Amp removed permission prompts in the 2026-05 rebuild — [Amp, Rebuilt](https://ampcode.com/news/neo)
- Codex has an OS sandbox plus approval policy and an optional automatic reviewer — [approvals docs](https://developers.openai.com/codex/agent-approvals-security)
- Goose stops after 1000 consecutive turns without user input by default — [Goose docs](https://goose-docs.ai/docs/guides/sessions/smart-context-management)

Checkpoints and undo
- Claude Code: files changed only by Bash are not tracked; most sub-agent edits are not restored; snapshots are swept after about 30 days — [checkpointing](https://code.claude.com/docs/en/checkpointing.md), [SDK checkpointing](https://code.claude.com/docs/en/agent-sdk/file-checkpointing.md)
- Cline: shadow Git repo, commit after each tool use; docs warn it can slow very large repos — [Cline checkpoints](https://docs.cline.bot/core-workflows/checkpoints.md)
- Conductor: snapshot of the branch state to a private Git ref before each agent reply — [Conductor checkpoints](https://docs.conductor.build/reference/checkpoints)
- Aider: commits each AI edit to git; `/undo` reverts — [Aider git](https://aider.chat/docs/git.html)
- Cursor: automatic snapshots of modified files, restore from the timeline — [Cursor docs](https://cursor.com/docs/agent/overview.md)
- Codex: `/undo` is gone; a maintainer wrote (2026-01-16) that the experimental version caused problems even for non-users and would need redesign — [codex #9203](https://github.com/openai/codex/issues/9203). App-server removed `thread/rollback`; `thread/revert` exists for paginated threads — [app-server README](https://raw.githubusercontent.com/openai/codex/main/codex-rs/app-server/README.md)

Cost and routing
- Antigravity has `/usage` — [CLI features](https://www.antigravity.google/docs/cli/features); over ACP there is no way to read quota (user request, open) — [agy #1793](https://github.com/google-antigravity/antigravity-cli/issues/1793)
- Codex app-server gives hosts `account/rateLimits/read` and `account/rateLimits/updated` — [OpenAI docs](https://learn.chatgpt.com/docs/llms-full.txt)
- Morph sells a prompt-complexity router that returns a model recommendation (vendor claim) — [Morph docs](https://docs.morphllm.com/guides/coding-agents.md)

### Inferences
- A host that only speaks ACP gets less than one that speaks Codex app-server and the Claude Agent SDK natively (steer, quota, rewind).
- A checkpoint taken by the host from the working tree, not from tool calls, would cover Bash, sub-agents and all vendors at once.

### Gaps
- OpenCode: docs have `/undo` and `/redo` ([TUI](https://opencode.ai/docs/tui/)) and a snapshots setting; details not read. Cursor routing and cost display not checked. Roo Code is shut down (2026-05-15, competitor/aggregator source only: [Morph page](https://www.morphllm.com/roo-code)). No harness called "Morphy" found; only Morph.

## Key question 2: What happens at a usage limit, on loop or hang, on a crash mid-turn, and when context fills?

### Takeaway
Claude Code now waits and resumes by itself at reset. Codex users still ask for that. No harness checked moves the task to another vendor.

### Cited Findings
- Claude Code (v2.1.234+): on a subscription limit, waits in the open session and continues after reset, on by default; the session must stay open — [interactive mode](https://code.claude.com/docs/en/interactive-mode.md). Desktop has an "Auto-continue when limits reset" checkbox. Session and weekly limits are shared across models; Opus/Sonnet limits can be dodged with `/model` — [errors](https://code.claude.com/docs/en/errors.md)
- Codex: auto-resume requests are open: [#21073](https://github.com/openai/codex/issues/21073) (+98), [#34188](https://github.com/openai/codex/issues/34188) (+15), [#48392](https://github.com/openai/codex/issues/48392) (+14). App-server reports `usageLimitExceeded` and `contextWindowExceeded` as turn errors — [OpenAI docs](https://learn.chatgpt.com/docs/llms-full.txt)
- Antigravity: changelog describes out-of-quota recovery menus with "Switch model" to another model family — [CHANGELOG](https://raw.githubusercontent.com/google-antigravity/antigravity-cli/main/CHANGELOG.md)
- Claude Code retries transient failures up to 10 times with backoff, has stream idle watchdogs and handles sleep-broken connections; it does not always retry a failure partway through a response — [errors](https://code.claude.com/docs/en/errors.md)
- Claude Code writes each message, tool use and result to local JSONL, enabling resume and fork — [how it works](https://code.claude.com/docs/en/how-claude-code-works.md)
- Codex app-server: after `thread/resume` of a running thread, the client gets unfinished items replayed (streamed text and last 20,000 characters of command output, best effort) — [app-server README](https://raw.githubusercontent.com/openai/codex/main/codex-rs/app-server/README.md)

### Inferences
- A host survives its own crash best if it persists the turn state and vendor session ids itself and reattaches on restart.

### Gaps
- Behaviour after a process crash mid-tool-call (re-run or not) is not documented in pages checked. Loop detection: nothing found for Claude Code, Codex or agy beyond Goose's turn cap; this is "not found", not "absent". Usage-limit behaviour of Cursor, Amp, OpenCode, Cline, Zed not checked.

## Key question 3: Most repeated complaints (anecdote: user reports, not verified)

### Takeaway
Quota burn and limits, missing undo, hangs, lossy or invisible compaction, and lost queued messages recur across vendors.

### Cited Findings
Limits and quota
- "Instantly hitting usage limits with Max subscription": +698, 1504 comments, open — [claude #16157](https://github.com/anthropics/claude-code/issues/16157)
- Multiple accounts in Claude Desktop: +1270, open — [claude #18435](https://github.com/anthropics/claude-code/issues/18435)
- Codex Plus limits: +270, 272 comments — [codex #58530](https://github.com/openai/codex/issues/58530). Sub-agent quota drain: [#54995](https://github.com/openai/codex/issues/54995); older [#9748](https://github.com/openai/codex/issues/9748) (+17, closed)
- `TaskStop` did not stop child agents; 750k tokens billed after kill (single report, closed as not planned) — [claude #82104](https://github.com/anthropics/claude-code/issues/82104)
- agy: custom agents over ACP used 4x quota (+66, closed) — [#1890](https://github.com/google-antigravity/antigravity-cli/issues/1890); 429 on a background safety check caused repeated re-review (+139, closed) — [#1886](https://github.com/google-antigravity/antigravity-cli/issues/1886). agy quota title-search total: 112.

Undo
- "Please make /undo back": +518, open — [codex #9203](https://github.com/openai/codex/issues/9203). Rewind that also reverts code: +236, open — [codex #11626](https://github.com/openai/codex/issues/11626)
- `/rewind` silently misses Bash edits in auto mode: +44, open — [claude #87575](https://github.com/anthropics/claude-code/issues/87575). Claude "rewind" title-search total: 207.

Hangs
- Stuck 5-20 minutes: +152, open — [claude #26224](https://github.com/anthropics/claude-code/issues/26224). SSE stream hangs with no timeout: +24 — [claude #33949](https://github.com/anthropics/claude-code/issues/33949)
- Title-search totals for "hang OR stuck": Claude Code 2077, Codex 1244, agy 75.

Compaction
- Title-search totals for "compaction": Claude Code 1017, Codex 523, OpenCode 909.
- Pre-compaction history kept on disk but not viewable: +94, open — [claude #27242](https://github.com/anthropics/claude-code/issues/27242)
- Idle compaction discarded context, no opt-out: +33, closed — [claude #98747](https://github.com/anthropics/claude-code/issues/98747)
- Codex: control over auto-compaction +131, open — [#4106](https://github.com/openai/codex/issues/4106); choose compaction model +19 — [#22486](https://github.com/openai/codex/issues/22486)

Unattended answering and queue
- Codex auto-resolves questions after 60 s: +231, open — [codex #28969](https://github.com/openai/codex/issues/28969). Claude Code's equivalent: +387, closed as completed — [claude #73125](https://github.com/anthropics/claude-code/issues/73125)
- Queued messages vanish or stick: [codex #26683](https://github.com/openai/codex/issues/26683) (+36), [#44781](https://github.com/openai/codex/issues/44781) (+54), both closed; several Cursor threads — [forum](https://forum.cursor.com/t/queue-message-major-bug/146887)

Other high-vote items
- AGENTS.md support in Claude Code: +552, open — [claude #31005](https://github.com/anthropics/claude-code/issues/31005)
- "Unusable for complex engineering" quality regression: +2072, closed — [claude #42796](https://github.com/anthropics/claude-code/issues/42796)

### Inferences
- Reaction counts across repos are not comparable (user bases differ); rank within a repo.

### Gaps
- No Hacker News or Reddit threads were opened; no forum counts. Cline, Goose, Aider top issues are low-signal here (Cline top open +58, Goose +5).

## Key question 4: What was tried and removed, and why?

### Takeaway
Amp is the clearest remover: it cuts features it says strong models make unnecessary. Codex removed `/undo` because the implementation caused problems.

### Cited Findings
- Amp (2026-05-06): removed Handoff (compaction made it obsolete), file rollback on message edit (little used, "best-effort", missed generated files), permission prompts, skill management commands, user-invokable skills, custom themes, manual `$` bash — [Amp, Rebuilt](https://ampcode.com/news/neo)
- Amp also removed TODOs, Amp Tab, custom commands and BYOK mode (search summary only, pages not opened) — [no more BYOK](https://ampcode.com/news/no-more-byok), [TODOs](https://ampcode.com/news/todos-are-done), [Tab](https://ampcode.com/news/tab-tab-dead)
- Codex `/undo`: see [#9203](https://github.com/openai/codex/issues/9203)
- Roo Code shut down to move to a cloud agent (secondary source) — [Morph page](https://www.morphllm.com/roo-code)

### Inferences
- Amp's handoff removal is within one model family. It does not show that cross-vendor handoff is unneeded, since no vendor can compact another vendor's session.

## Key question 5: What does nobody do well across vendors? Openings

### Takeaway
A host's advantage is what no single vendor will build: continuity across vendors, one undo, one quota view, and a durable record outside any agent's context.

### Openings (ranked by reach x feasibility; ranking is inference)
1. Limit reached: offer to continue now on another vendor, or wait and resume at reset, surviving app restart. Reach: every subscription user. Feasibility: high for Codex (`usageLimitExceeded`, rate-limit events) and Claude (reset time shown); agy quota not readable over ACP ([#1793](https://github.com/google-antigravity/antigravity-cli/issues/1793)). Demand: [#21073](https://github.com/openai/codex/issues/21073).
2. Host-level checkpoint per turn (private git ref or shadow repo) restoring files from any agent, Bash and sub-agents included, with conversation rewind. Reach: all coding users. High; Conductor and Cline prove the method. Watch large repos, untracked and ignored files, and edits the user made meanwhile. [#9203](https://github.com/openai/codex/issues/9203)
3. One quota and cost meter for all providers, including sub-agents, with a stop button that kills the whole process tree. High for Codex, partial elsewhere. [#54995](https://github.com/openai/codex/issues/54995), [claude #82104](https://github.com/anthropics/claude-code/issues/82104)
4. Full transcript always scrollable; compaction marked, never silent; the handoff summary shown and editable. High, the host owns its record. It cannot stop vendor-internal compaction. [#27242](https://github.com/anthropics/claude-code/issues/27242), [#98747](https://github.com/anthropics/claude-code/issues/98747)
5. Never auto-answer a question or approval; queue them per agent and notify. Very high, cheap. [#28969](https://github.com/openai/codex/issues/28969)
6. Stall watchdog: show time since last event; offer interrupt, retry, or switch vendor. Medium-high; long thinking must not be killed automatically. [#26224](https://github.com/anthropics/claude-code/issues/26224)
7. Durable queue and real steer per agent (never drop a message; say "will steer" or "will queue" by capability). High for Codex and Claude; agy over ACP may only queue (inference). [Zed limitation](https://zed.dev/docs/ai/agent-panel.md), [#26683](https://github.com/openai/codex/issues/26683)
8. One set of project instructions fed to every agent (AGENTS.md). High, cheap. [#31005](https://github.com/anthropics/claude-code/issues/31005)
9. Teams with host-enforced write ownership and review by a different vendor. Vendors rely on instructions to avoid overwrites ([agent teams](https://code.claude.com/docs/en/agent-teams.md)). Enforcement is only reliable if writes are sandboxed or diffed afterwards, since Bash bypasses tool hooks. Demand for cross-vendor review is not measured.

### Gaps
- Each "nobody does this" claim covers only the products and pages checked. Third-party wrappers (for example auto-resume scripts) exist and were not reviewed.
