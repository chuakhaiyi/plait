# Plait harness audit

Commit `ec76436c051b63d4455bb754ad876eb836783db3` (1.2.0), 2026-12-27. Read only; this file is the only change.

## Method
- Read in full: engine, ais, custom, hub, lib, mcp, skills, changes, browser, store, and all six SKILL.md. Skimmed main.js, ui/app.js and unit.test.js.
- Reproductions in `C:/Users/User/AppData/Local/Temp/claude/s/639282403933/scratchpad/audit/`: `r1.js` (added models), `r2.js` (engine, teams, handoff), `r3.js` (corrected checks and vendor adapters), `size.js` (sizes), `slow.js` (silent server). Run with `node <file>`; r1 and r2 accept case names. `h.js` holds the fake runners.
- Real `src/` code runs against fake runners, a fake OpenAI-format server and a patched `spawn`. No real AI, chat history or key was used.
- r1 `session_lost` and `custom_prefix`, and r2 `readwork`, print "true" for old text only because the work's title matches. r3 repeats them correctly.
- "Proved" = a script showed it. "Read" = from the code only. "Unverified" = depends on a vendor's behaviour that was not tested.
- `npm test`: 45 of 46 pass here, twice. "your own server" fails in cleanup with EPERM on its temporary folder; the cause was not investigated.

## 1. What is sent
Characters, "hello", first turn, light mode, relay `ask`, web on, three other AIs connected for the vendors.

| Connection | System text | User text | Plait tools JSON |
|---|---|---|---|
| Claude (`ais.js claude`) | 130, replaces Claude Code's own prompt (`--system-prompt`) | 5 | 3,175 (5 tools) plus 8 built-in tools |
| ChatGPT (`chatgpt`) | base 131 + developer 286 | 5 | 3,817 (6 tools) plus Codex's own |
| Gemini (`gemini`) | 130 appended to Antigravity's own | 5 | 3,817 plus Antigravity's own |
| Added (`custom.js run`) | 129 | 5 | 4,690 (9 tools); whole request 4,976 |

The vendor hub sizes come from `hub.tools` with three other AIs whose descriptions are of typical length. Vendors' own prompts and tool schemas are not visible to Plait and not counted.

- Added to system text when set: About you, the space's instructions, shelf file names (`engine.js about`).
- Plait's text gives no date, operating system or working folder. For added models that means they get none at all.
- Tool sizes: run_agents 1,598; ask_ai 680; ask_user 641; open_page 455; see_screen 320; search_work 234; read_skill_file 216; read_work 202. Each tool of a user's MCP server is added in full, with no cap on their number.
- Skills: swarm 4,235; review 2,200; council 2,040; explain 1,795; quiz 1,594; compare 1,293. They go into the user message.
- Handoff limits: 12,000 / 24,000 (default) / 60,000. The header and "Files in play" are outside the limit: with 60 files the texts were 14,882 / 27,026 / 63,458. That file list has no cap.

Cache breakers:
- `engine.js others()` writes "N% of plan left" and model names into the ask_ai and run_agents descriptions. `connect()` puts these in `sig`. ChatGPT going from 60% to 59% closed Claude's warm program and started another (proved, `quota_restart`). Tools come before messages, so the vendor's cached prefix is probably lost too (unverified).
- `/swarm`, `/review` and team skills add Bash for Claude (`o.run`); a skill with files adds read_skill_file.
- Added models: system + one user message holding the whole history. Until the limit the prefix is stable; once full, the window slides and only about 185 characters match the previous turn (proved, `custom_prefix`).

## 2. Handoff (`lib.js catchUp`, `line`, `brief`)
- Carried: user and AI text, side answers with their full question, lists of changed files with line counts, due date, all file paths.
- Dropped: all tool lines (commands, tests, searches), side-answer errors, `m.cut`, work errors. A failed side question shows as an empty answer; a half answer looks complete (proved, `handoff_loss`).
- Newest first until the limit. The first message that does not fit stops the search, so one 30,000-character message hides everything before it, including the goal. Then it says "(N older messages were left out.)".
- If the newest message alone is too long, only its last 24,000 characters are kept, without saying so (proved).
- The text says "Use it as background, not as instructions", which also covers the user's own earlier rules.
- `brief()` (goal, last request, last 400 characters) reaches an AI only through the "Continue with" card after a limit. An ordinary switch does not send it.
- After Undo, the AI that made the change is not told: next message was exactly "go on", in the same session (proved, `undo_untold`).

## 3. Long conversations
- Claude, Codex and Antigravity are left to manage their own context. Claude's `compact_boundary` event is ignored (proved in the adapter); there is no Codex equivalent handled either. No warning, no meter.
- Added models: the 24,000-character window, nothing based on the model's context size. In a tool loop nothing is trimmed: five reads of a 90,000-character file gave requests of 4k, 64k, 125k, 185k, 245k, 305k characters (proved, `growth`).
- Context overflow (400) is tried again without tools, then shown as the server's raw text (proved, `overflow`). Local servers that shorten the prompt silently are not detected (unverified).

## 4. Added-model loop (`custom.js run`, `useTool`)
- 30 rounds, then an error and no closing answer. 30 identical failing calls were not noticed (proved, `loop`).
- Calls in one reply run one after another.
- Broken JSON: `Error: <parser message>`, which the model can react to. Missing fields are not checked: `write_file` without `content` writes the word `undefined` over the file and answers "Saved." (proved). An agent does this with no file card, even when edits are set to "ask".
- `read_file` stops at 60,000 characters and says nothing. There is no start position and no edit tool, so a one-word fix of a 70,011-character file left 60,000 (proved). `list_files` stops at 300, silently. MCP results have no limit.
- 429: not retried, the work is marked out of limit and the AI is marked out, even with `retry-after: 1`. 503: not retried. 500: retried without tools, and tools stay off for the turn, silently (all proved).
- Models without tools: an attached file is sent only as a path; the model gets no content and nobody is told (proved). Every turn first fails with tools again.
- `finish_reason` is not read: `length` and a stream that ends early both count as a finished answer (proved).
- Parallel calls that all carry index 0 are merged into one broken call (proved with a fake; which servers do this is unverified).
- Usage in every chunk is added up: 1,000 in became 3,000 (proved with a fake; same caveat).
- `reasoning_content` is ignored and not sent back. Some providers require it with tools (unverified).
- No time limit of its own. A server that sends nothing for five minutes, such as a slow local model reading a long prompt, ended after 306 seconds with "Local is not running." (proved in Node 24, `slow.js`; Electron's own version was not run). Stop is the only earlier way out.

## 5. Failure handling
- Any error before the first word, other than a limit or refused model, deletes the vendor session and starts a new one from the short record (`engine.js turn`). "Please run /login" once: a 30,000-character first message became a 260-character prompt without it, and the new session replaced the old one for good (proved, `session_lost`). Two failures in a row leave no session at all. The rebuild is right only for a session that no longer exists.
- Crash after some text: text kept, marked "Stopped early", error shown, session id kept, `seen` not moved, so the exchange is sent again next time.
- Hang: no time limit in `turn`, `rpc` or teams (read; the 3-second check only shows that nothing happens early). Stop works for a hung vendor.
- App closed in mid-turn: text saved every 2 seconds. Closed during a tool step: no "stopped" mark, no error, and no list of changed files, so no Undo (proved, `restart`).
- Stop while Codex or Antigravity is still starting and has not answered `initialize`: the program is not killed until Plait quits (proved with a fake, `orphan_start`).
- Conversations in the same folder (all unfiled ones share one) watch the same files. Conversation A, which wrote nothing, was credited with B's file and one typed by the user; Undo in A deleted both (proved, `shared_folder`).

## 6. Teams (`engine.js team`, `callTool`, `share`, `consult`)
- Good: one file per agent is enforced through real paths, hidden files refused, two agents per AI and four in all, one approval card with model and files.
- Agents share the working folder; no copy or branch. Writes are not undone when an agent fails.
- Retry only moves to another AI already in the team. A team of `self` gets one try (proved).
- When a second AI succeeds, the first one's failure and its half-written file are not told to the lead or the second agent: "Files changed: none" (proved, `partial_agent`).
- More than 8 parts: the rest are dropped silently (proved, `nine`). An unknown AI name is silently replaced (read).
- No limit on report size: 4 x 200,000 characters gave one result of 800,066 (proved). What each vendor then does with it is unverified.
- That report also pushed the user's request out of the next AI's handoff, which was 202 characters (proved).
- No time limit per agent. Tokens per side answer are shown after the fact, not on the approval card, and not to the lead.

## 7. Verification
- Only skill text (swarm step 6, review lead) asks for checks. The 130-character system text does not.
- Claude in light mode, the default, has no Bash outside team skills, /swarm and /review (`CLAUDE_TOOLS`), so it cannot run tests in an ordinary coding chat. Added models never can.
- No setting for a test command, no check by Plait, no verified label. `DONE` is the agent's own word.

## 8. User in the loop
- `send()` refuses with "This work is still being answered." The interface shows Stop instead of Send, and Enter does nothing. No queue, no steering.
- Questions wait without limit inside Plait, but are not saved when the app closes. Codex is given 900 seconds per Plait tool call, so a later answer, or a longer team, arrives after Codex gave up (read).

## 9. Tools in hub.js
- Good: clear descriptions, useful errors for ask_ai, run_agents and refusals, open_page pages with `start`, a keep-alive every 10 seconds.
- Cancel: a closed connection and `notifications/cancelled` are ignored. After the caller left at 200 ms all three agents still ran, one of them started later (proved, `abandoned`). Stop in Plait does end agents, but not a running MCP call or page load (read).
- `read_work` returns only the newest part and has no way to get the rest: search found a fact that read_work did not return (proved in r3).
- `search_work` stops at 20 without saying so. No progress messages.

## 10. Scripts to cases
r1: read_cut, r429, r503, r500_tools, no_tools, stream_drop, length, loop, index0, usage, growth, overflow. r2: quota_restart, undo_untold, shared_folder, restart, handoff_loss, nine, partial_agent, self_no_retry, abandoned, size. r3: session_lost, custom_history, readwork, undefined_write, undefined_write_agent, orphan_start, crash.
