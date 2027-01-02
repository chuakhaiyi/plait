<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/source-dark.webp">
  <img src="docs/img/source-light.webp" alt="Plait. One desktop app for your own AIs. Three strands join into one cord behind a window where Claude asks before it edits a file.">
</picture>

<p>
  <a href="https://github.com/chuakhaiyi/plait-site/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/chuakhaiyi/plait-site?style=flat-square&label=release&labelColor=1c2530&color=b5326f"></a>
  <a href="LICENSE"><img alt="licence: MIT" src="https://img.shields.io/badge/licence-MIT-b07a1e?style=flat-square&labelColor=1c2530"></a>
  <a href="https://github.com/chuakhaiyi/plait-site#readme"><img alt="platform: Windows" src="https://img.shields.io/badge/platform-Windows-1b8a84?style=flat-square&labelColor=1c2530"></a>
</p>

Plait is a Windows app that runs your own Claude, ChatGPT and Gemini accounts side by side, along with local models and any service that uses the OpenAI chat format. It keeps the work in spaces, shows which AI did what, and passes the work on when one AI reaches its limit.

This repository is the source code. **To use Plait, [download it here](https://github.com/chuakhaiyi/plait-site#readme)**, or see [the website](https://plait.convistudio.workers.dev).

[Quick start](#quick-start) · [How it works](#how-it-works) · [Around the code](#around-the-code) · [User guide](docs/GUIDE.md) · [Contributing](CONTRIBUTING.md)

## What it does

### Several AIs, one piece of work

Any AI can carry on where another stopped. It gets the newest messages whole and short notes on the rest, and can look up any older message. Long chats are compacted the same way, for every AI. For research, ideas, checks and big tasks an AI opens threads by itself, and Plait picks the AI and model for each part. With `/swarm`, one AI splits a big task and leads the others. You approve the team first, and each agent can write only the files it was given.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/team-dark.webp">
  <img src="docs/img/team-light.webp" alt="Claude proposes three agents, Gemini, ChatGPT and Claude, each with its own part, and waits for approval.">
</picture>

### See who is doing what

Every helper an AI starts opens as a thread. You can read it, talk to it or stop it. It keeps its role, so a later message about its work goes back to it instead of to a new helper. Finished threads can be put away on a spool and brought back at any time. The overview beside the chat shows which threads are running, the plan, the files made, the sources to cite, and which AI did what.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/overview-dark.webp">
  <img src="docs/img/overview-light.webp" alt="Two threads check an essay side by side. The overview lists them with the plan, the files made and the sources.">
</picture>

### A goal for a space

Set a goal and it is split into jobs. Plait picks an AI for each, and every job runs in a chat of its own. The board shows what is at work, what needs you and what is ready. Plait compares each report with the files that really changed, so "done" is more than a claim. For work that matters, an AI other than the writer can review it first and send its findings back. Known routes, such as sources, outline, reviewed draft, start with one sentence. Any chat can start jobs too, and the reports come back to that chat. More in [the guide](docs/GUIDE.md#the-board-and-a-goal-for-a-space).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/coordinator-dark.webp">
  <img src="docs/img/coordinator-light.webp" alt="The board of a space for a history essay. Claude and ChatGPT each draft a part, a reference list by Gemini needs a look because no file changed, the outline is ready, and a check of the quotes comes next.">
</picture>

Good for work with several parts:

- **An assignment:** sources and an outline first, then the drafts side by side, then a check of every quote.
- **A feature with tests:** the page, the server part and the tests as separate jobs.
- **A comparison:** one job for each option, and a last one that puts them in a table.
- **A long clean-up:** many documents or a list of bugs, in batches.

You can also write a long task in any chat. Its AI splits it into jobs by itself, and the reports come back there.

For one question or a small fix, a normal chat is quicker: every job reads its own background first, so splitting small work uses more tokens.

### Who is doing what

One page for all your spaces: what needs you, what has gone quiet, what each AI does at this moment, and what just finished. Hand a chat that is stuck to another AI from there. A second page shows where your tokens went, by day, space and chat.

### A memory every AI can use

Each space remembers its files and conversations and how they are linked. Plait looks there for every message and gives the AI the places that fit, also late in a long chat, instead of letting it read the whole folder again. You can walk through the same memory as a map in depth, and turn it off for any space.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/memory-dark.webp">
  <img src="docs/img/memory-light.webp" alt="The memory of a space as a map of linked points. The files and chats that Gemini used are lit in its colour.">
</picture>

### Pages and files beside the chat

Ask for an essay and it opens as a page that you can edit and save as Word, PDF or text. PDFs, spreadsheets, web pages and code open there too.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/page-dark.webp">
  <img src="docs/img/page-light.webp" alt="An essay on osmosis is open as a page beside the chat, with its versions and an Edit button.">
</picture>

### Nothing changes without your yes

The AIs ask before they change a file or run a command, and you see the exact lines first. After an answer you can undo the files that Plait saw the AI write.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/code-dark.webp">
  <img src="docs/img/code-light.webp" alt="Claude wants to edit lessons.js. The changed lines are shown above the buttons Allow once, Allow all file changes in this work, and Do not allow.">
</picture>

### Your apps, for every AI

Sign in to Notion, Canva, GitHub or another app once, and all your AIs can work with it. If an AI needs an app you have not connected, it asks for it in the chat and goes on afterwards.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/apps-dark.webp">
  <img src="docs/img/apps-light.webp" alt="Plugins and tools lists apps with their marks, such as Notion, Canva, Dropbox and GitHub, each with a Connect button.">
</picture>

### In your language

The app speaks English, Bahasa Melayu and 简体中文. Switch in Settings, under Look. The texts are in [`ui/lang`](ui/lang), and `npm test` says what a language is missing.

### Work that repeats by itself

An automation is a line you read from left to right: when it runs, which AI does what, and where the answer lands. Make one by hand, or ask for it in any chat.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/autos-dark.webp">
  <img src="docs/img/autos-light.webp" alt="The Automations page. Every weekday at 8, Gemini finds the news and Claude sums it up.">
</picture>

### Tidy by hand

Drag a chat onto a space to move it, including chats made in the AIs' own programs.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/drag-dark.webp">
  <img src="docs/img/drag-light.webp" alt="Two unfiled chats are picked up one after the other and dropped on their spaces, BIO 204 and History seminar, in the sidebar.">
</picture>

There is more in [the user guide](docs/GUIDE.md): skills, plugins and MCP servers, checks after changes, export, and what the AIs may do.

## How it works

Plait does not sign in to Claude, ChatGPT or Gemini itself. It runs each vendor's own program, unmodified. You sign in on the vendor's own page, so Plait never sees those passwords or login tokens. Apps you connect, such as Notion, give Plait a key of its own, which Windows encrypts for your account. Conversations stay in a database on your computer.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/img/map-dark.webp">
  <img src="docs/img/map-light.webp" alt="The window talks to the engine. The engine runs Claude Code, Codex, Antigravity CLI and local models or services, saves to this computer, and has its own MCP server, which any AI can use to ask another.">
</picture>

Why it is built this way is in [the harness report](reports/AI%20agent%20harness%20design.md) and [the design notes](PROPOSAL.md).

## Quick start

You need Windows and a current [Node.js](https://nodejs.org).

```sh
git clone https://github.com/chuakhaiyi/plait.git
cd plait
npm install
npm start
```

To talk to an AI, press Install or Sign in on the first screen. Plait uses the vendor's own program: Claude Code (`claude`), Codex (`codex`) or Antigravity CLI (`agy`). You can also add a local model in Settings, under Your AIs.

| Command | What it does |
|---|---|
| `npm start` | Runs the app from the source |
| `npm test` | Runs the tests. They use no AI plan |
| `npm run native` | Builds the fast part of the memory from `native/`. Needs [Rust](https://rustup.rs). Without it Plait runs the same work in JavaScript, slower and up to 20,000 files for each space |
| `npm run build` | Makes `dist/Plait-Setup-<version>.exe`. Needs Rust too |

## Around the code

It is plain JavaScript on Electron, with four small libraries and no build step for the interface. Reading and indexing the files of a space is Rust.

| Path | What is in it |
|---|---|
| [`src/engine.js`](src/engine.js) | Runs each piece of work: who is speaking, what is saved, what needs your yes |
| [`src/ais.js`](src/ais.js), [`src/custom.js`](src/custom.js) | Claude, ChatGPT and Gemini through their own programs, and the agent loop for every AI that speaks the OpenAI chat format |
| [`src/tools.js`](src/tools.js) | The file, picture and command tools those AIs get |
| [`src/readers.js`](src/readers.js), [`src/office.js`](src/office.js), [`src/pdf.js`](src/pdf.js), [`src/sights.js`](src/sights.js) | Reading documents: Word and PowerPoint, PDF, which pages an AI must see as pictures, and who reads long ones |
| [`src/hub.js`](src/hub.js) | Plait's own MCP server, which lets one AI reach the others |
| [`src/connect.js`](src/connect.js), [`src/apps.js`](src/apps.js), [`src/programs.js`](src/programs.js) | The apps you can connect and how you sign in to them, and signing in to or installing the vendors' programs |
| [`src/vault.js`](src/vault.js) | The memory of each space: what it keeps, how it answers, and the points and links of its map |
| [`src/vault-around.js`](src/vault-around.js) | Before an answer ends: new code or paragraphs that are there already, and files that usually change together |
| [`src/secrets.js`](src/secrets.js) | Which files hold passwords or keys: one list for the memory, the readers and every AI's file tools |
| [`src/disk.js`](src/disk.js), [`src/proc.js`](src/proc.js), [`src/reach.js`](src/reach.js) | One way each to check and replace files, start and stop Windows programs, and reach the internet |
| [`ui/mention.js`](ui/mention.js) | Passages and files you point at in a message: tags on the screen, plain quotes for the AI |
| [`native/`](native), [`src/vault-native.js`](src/vault-native.js) | The same reading, splitting and indexing in Rust. `src/vault-*.js` does it too, and `test/native.test.js` checks that both give the same result, so change them together |
| [`src/board.js`](src/board.js) | The board of a space: its goal and jobs, when they start, what is checked, and the review by another AI |
| [`ui/i18n.js`](ui/i18n.js), [`ui/lang/`](ui/lang) | The languages of the app |
| [`src/limits.js`](src/limits.js) | How each AI says that its plan is used up, and until when |
| [`src/words.js`](src/words.js), [`src/spark.js`](src/spark.js) | What Plait looks for in a message, in 19 languages, and the hint it gives the AI |
| [`src/routes.js`](src/routes.js), [`src/usage.js`](src/usage.js) | Known orders of jobs, and where the tokens went |
| [`src/pages.js`](src/pages.js), [`src/viewer.js`](src/viewer.js) | Pages that AIs write, and opening files safely beside the chat |
| [`src/setup.js`](src/setup.js), [`src/update.js`](src/update.js) | The installer and the updates |
| [`ui/`](ui) | The interface: its own icons, controls, calendar and scroll bars |
| [`skills/`](skills) | The skills that come with Plait, such as `/swarm` and `/council` |
| [`test/`](test) | Tests for undo, handoff, retries, checks, teams, sync and more |
| [`site/`](site) | The website |

More to read: [the design rules](DESIGN.md) and [website and releases](docs/RELEASING.md).

## Contributing

Bug reports, ideas and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Please report security problems privately, as [SECURITY.md](SECURITY.md) explains.

## Credits

Plait's own skills take ideas from [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan (MIT licence). The wording is Plait's own.

- `/swarm`: racing several AIs on one task, retrying a part that failed, and asking for proof.
- `/review`, `/council` and `/compare`: separate opinions first, then checking each claim.
- `/automation`: runs that are safe to repeat, never blocking on the user for small choices, and showing proof of the result.

`/debate` follows what studies of AI debates found, and copies no other tool. Judges do best after one or two rounds, and lean to longer texts and to a place in the order ([Khan et al., 2024](https://arxiv.org/abs/2402.06782)). Debaters give up right answers just to agree ([Wynn et al., 2025](https://arxiv.org/abs/2509.05396)). So there is one reply, a limit on length, a given side for each, a random order and no names.

Plait Delegation, which chooses the AI and model for all work that is handed on, follows ideas from [Advanced Delegation](https://github.com/NousResearch/hermes-official-plugins/tree/main/advanced-delegation) by Nous Research (MIT licence), whose model routing is by Ziad Osama El-Boshy: go by the kind of work, start with the cheapest that does it well, learn from results, and move up only when the model was the problem.

Compacting learned from [context-mode](https://github.com/mksglu/context-mode) by Mert Koseoglu: keep what is open rather than what is recent, and leave a pointer to everything that is left out. Plait uses none of its code.

The memory of a space takes the idea of a linked map for AIs from [graphify](https://github.com/Graphify-Labs/graphify) by Safi Shamsi and contributors (Apache-2.0 licence). Its code is Plait's own.

The outlines of most app marks come from [Simple Icons](https://simpleicons.org) (CC0). The marks belong to their companies, and naming an app does not mean that its company supports Plait.

The studies behind the harness are listed in [the report](<reports/AI agent harness design.md>).

## Licence

[MIT](LICENSE). Plait also includes [Electron](https://github.com/electron/electron), [marked](https://github.com/markedjs/marked), [DOMPurify](https://github.com/cure53/DOMPurify), [Temml](https://github.com/ronkok/Temml) and [PDF.js](https://github.com/mozilla/pdf.js), each under its own licence. The AI programs that Plait runs are not included and have their own terms. Plait is an independent project and is not made or endorsed by Anthropic, OpenAI or Google.
