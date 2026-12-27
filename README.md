# Plait

One Windows app for your own AIs: Claude, ChatGPT, Gemini, local models and any service that uses the OpenAI chat format. It keeps your work in spaces, shows which AI did what, and lets another AI carry on when one runs out. Design notes and sources are in [PROPOSAL.md](PROPOSAL.md).

Plait is free and open source under the [MIT licence](LICENSE). It is an independent project and is not made or endorsed by Anthropic, OpenAI or Google.

## Install

Download it from [the website](https://plait.convistudio.workers.dev/download) or [the releases page](https://github.com/chuakhaiyi/plait-site/releases/latest) and open it. It installs for your Windows account only and needs no administrator rights.

The file is not signed, so Windows SmartScreen may warn about it. Smart App Control, if it is on, blocks it.

Claude, ChatGPT and Gemini each need their own program, signed in by you: Claude Code (`claude`), Codex (`codex`) and Antigravity CLI (`agy`). An AI that is missing or signed out is marked in the sidebar. You can add others in Settings, under Your AIs.

## Updates

Plait looks for a new release when it opens and once a day, and installs it when you quit. You can turn this off or check yourself in Settings, under About. Updates come from the public repository `chuakhaiyi/plait-site`, so no GitHub account is needed. Plait checks each download against the fingerprint GitHub gives for it.

## Skills, plugins and servers

Type `/` in a message.

- `/swarm`: one AI splits a big task and leads the others. Each agent can write only the files it was given and cannot run commands. Simple parts go to a small model and hard parts to a strong one. It can also let several AIs make the same thing and merge the best parts, and it retries a part that failed. You approve the team first.
- `/compare` and `/review`: other AIs answer the same question, or check the last answer.
- `@name question`: asks one other AI on the side.
- `/automation`: turns a sentence into work that repeats by itself.
- `/council`, `/explain`, `/quiz`, and your own.

Plain words work too, at the start of a message. "Team up with Gemini and ChatGPT to…" starts a team of the AIs you name, and "ask ChatGPT about…" or "communicate with ChatGPT to…" goes to that AI. If you name one that is not connected, Plait says so.

Open **Plugins and tools** to change what your AIs can use:

- **All AIs:** edit or write skills, add one from a folder or GitHub, and add MCP servers. Plait runs these servers itself, so they also work with AIs you connected.
- **Claude, ChatGPT, Gemini:** add, remove and set up the plugins and servers of that AI's own program. These changes also apply outside Plait.

Every AI can open web pages. Seeing your screen is off until you turn it on in Settings, under Permissions, and then asks each time. Controlling the computer is not built in; you can add a server for it.

## Automations

An automation is work that Plait starts by itself. Each one is a line you read from left to right: when it runs, which AI does what, and where the answer lands. Press any part of the line to change it.

- **Make one:** say it in the Automations tab, or in any chat, to any AI: "Every weekday at 8, let Gemini find the news and Claude sum it up." You see every step and confirm before it is saved. "Repeat this" in a conversation's menu turns its messages into steps.
- **When:** on chosen days, every few hours, once, or only when you press Run.
- **Steps:** up to six, each with its own AI. Each step sees the answers before it, and a step can start with a skill such as `/council`. From the second run on, it is also given the last answer, so that it can report what is new.
- **If an AI is out:** the next in your order does its part. An AI on your own computer is never replaced, because you may have chosen it to keep things private.
- **Permissions stay the same.** A step that needs your yes waits for it and notifies you. "Always allow" holds for later runs of that automation until you change its steps, and its menu can take it back.
- **Plait must be running.** Closing the window keeps it by the clock, where automations carry on. You can turn this off in Settings, under About. A run missed while Plait was not running happens once when it starts.

An automation cannot make or change other automations. After restoring a backup, all of them are off.

## Reading and keeping answers

- Formulas in LaTeX are drawn, and every code block has a copy button. Copying an answer keeps its formatting in Word and similar programs.
- Before an AI changes a file, you see the lines it changes. After each answer you see which files changed and can undo it. Undo only touches files that Plait saw the AI write. Files that may be yours or another conversation's are listed, but left alone.
- `Ctrl+K` finds a word in any conversation and opens it at that place. `Ctrl+F` searches the open one.
- Drag a conversation or a synced chat onto a space in the sidebar to move it there, or onto **New space**. `Esc` puts it back. The menu you get by right-clicking it does the same.
- Conversations and whole spaces can be saved as Word, PDF or Markdown.
- A space can hold instructions and files that every AI there gets, and passages you saved. Its menu writes one AI-use statement for all its work and lists the web pages named in it as BibTeX.
- Other keys: `Ctrl+N` new, `Ctrl+,` settings, `Alt+Y` and `Alt+N` to answer a permission question, up arrow in an empty message box for your last message, `Esc` to stop an answer.

## Long and unattended work

- **Send while it works:** a message you send during an answer waits and goes next. An empty message box stops the answer.
- **Check after changes:** in a space, open "What every AI should know here" and enter a command such as `npm test`. The AIs can run it, after asking you, and see the real result. If you let it run without asking, Plait runs it after every change and gives a failure back to the AI once. The command runs code the AI has just written, with your rights, so allow this only for projects you trust.
- **When a limit resets:** the "is out" card can continue the work by itself, as long as Plait is open.
- **When something breaks:** a short fault is tried again in the same session. A cut answer is marked and can be continued, also after Plait was closed.
- **Handing over:** the next AI gets what you asked for from the start, the last failures, the state of the check and the newest messages.
- **Small models:** long conversations with an AI you added are shortened to fit the room its model has.

The reasons and the sources are in [AI agent harness design](reports/AI%20agent%20harness%20design.md).

## Where things are

The setup asks for these folders. The usual ones are:

- Conversations and settings: `%APPDATA%/Plait/plait.db`
- Keys for added AIs and servers: always `%APPDATA%/Plait/keys.json`, encrypted by Windows for your account and never part of a backup
- Files the AIs work on: `Documents/Plait/<space name>`, or a folder you choose

## What the AIs may do

They ask before they change a file or run a command. In Settings, under Permissions, you can allow file changes inside a space's folder. Files and folders whose name starts with a dot always ask, because they can hold settings that run programs. An AI that is asked by another one cannot change files, except the files you approve for it in a team.

Settings files inside a folder are not loaded, for the same reason. Your own Claude Code, Codex and Antigravity settings are.

## Website

`site/` is Plait's website: `index.html` is the front page and `design.html` shows the design system. It is plain HTML, CSS and JavaScript with nothing to build, so you can open `site/index.html` in a browser or put the folder on any web host. It is not part of the installed app.

It is online at https://plait.convistudio.workers.dev. To publish your changes, run `npx wrangler deploy` in this folder, signed in to the Cloudflare account that owns it. The settings are in `wrangler.jsonc`.

The public repository `chuakhaiyi/plait-site` holds the installers and a copy of `site/`.

The download buttons lead to `site/download.html`, which starts the download and explains the Windows warning. With each release, change `VERSION` and `HASH` at the top of `site/common.js`; `npm test` fails if they do not match `package.json` and the built installer. The installer itself goes in the releases of `chuakhaiyi/plait-site`.

The site copies its icons and colours from the app. `npm test` fails when the two stop matching. The screenshots in `site/img/` show made-up work. The design rules are in [DESIGN.md](DESIGN.md).

## Develop

- `npm install`, then `npm start`
- `npm test` runs the logic tests. They use no AI plan. `test/harness.test.js` covers undo, handoff, retries, checks and teams.
- `npm run build` makes `dist/Plait-Setup-<version>.exe`.
- To release: raise the version in `package.json` and run `npm run build`. Then set `VERSION` and `HASH` in `site/common.js`, run `gh release create v<version> dist/Plait-Setup-<version>.exe -R chuakhaiyi/plait-site`, and publish the website.

## Contribute

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems privately, as [SECURITY.md](SECURITY.md) explains.

## Credits

Plait's own skills take ideas from [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan (MIT licence). The wording is Plait's own.

- `/swarm`: racing several AIs on one task, retrying a part that failed, and asking for proof.
- `/review`, `/council` and `/compare`: separate opinions first, then checking each claim.
- `/automation`: runs that are safe to repeat, never blocking on the user for small choices, and showing proof of the result.

The studies behind the harness are listed in [the report](<reports/AI agent harness design.md>).

## Licence

[MIT](LICENSE). Plait also includes [Electron](https://github.com/electron/electron), [marked](https://github.com/markedjs/marked), [DOMPurify](https://github.com/cure53/DOMPurify) and [Temml](https://github.com/ronkok/Temml), each under its own licence. The AI programs that Plait runs are not included and have their own terms.
