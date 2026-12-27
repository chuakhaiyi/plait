# Plait

One Windows app for your own AIs: Claude, ChatGPT, Gemini, local models and any service that uses the OpenAI chat format. It keeps your work in spaces, shows which AI did what, and lets another AI carry on when one runs out. Design notes and sources are in [PROPOSAL.md](PROPOSAL.md).

## Install

Download `Plait-Setup-<version>.exe` from this repository's Releases page and open it. It installs for your Windows account only and needs no administrator rights.

The file is not signed, so Windows SmartScreen may warn about it. Smart App Control, if it is on, blocks it.

Claude, ChatGPT and Gemini each need their own program, signed in by you: Claude Code (`claude`), Codex (`codex`) and Antigravity CLI (`agy`). An AI that is missing or signed out is marked in the sidebar. You can add others in Settings, under Your AIs.

## Updates

Plait looks for a new release when it opens and installs it when you close it. You can turn this off or check yourself in Settings, under About. The releases are private, so this needs [GitHub CLI](https://cli.github.com), signed in to an account that can see this repository. Plait checks each download against the fingerprint GitHub gives for it.

## Skills, plugins and servers

Type `/` in a message.

- `/swarm`: one AI splits a big task and leads the others. Each agent can write only the files it was given and cannot run commands. Simple parts go to a small model and hard parts to a strong one. It can also let several AIs make the same thing and merge the best parts, and it retries a part that failed. You approve the team first. The race, retry and proof rules were inspired by [pstack](https://github.com/cursor/plugins/tree/main/pstack).
- `/compare` and `/review`: other AIs answer the same question, or check the last answer.
- `@name question`: asks one other AI on the side.
- `/council`, `/explain`, `/quiz`, and your own.

Plain words work too, at the start of a message. "Team up with Gemini and ChatGPT to…" starts a team of the AIs you name, and "ask ChatGPT about…" or "communicate with ChatGPT to…" goes to that AI. If you name one that is not connected, Plait says so.

Open **Plugins and tools** to change what your AIs can use:

- **All AIs:** edit or write skills, add one from a folder or GitHub, and add MCP servers. Plait runs these servers itself, so they also work with AIs you connected.
- **Claude, ChatGPT, Gemini:** add, remove and set up the plugins and servers of that AI's own program. These changes also apply outside Plait.

Every AI can open web pages. Seeing your screen is off until you turn it on in Settings, under Permissions, and then asks each time. Controlling the computer is not built in; you can add a server for it.

## Reading and keeping answers

- Formulas in LaTeX are drawn, and every code block has a copy button. Copying an answer keeps its formatting in Word and similar programs.
- Before an AI changes a file, you see the lines it changes. After each answer you see which files changed and can undo it.
- `Ctrl+K` finds a word in any conversation and opens it at that place. `Ctrl+F` searches the open one.
- Conversations and whole spaces can be saved as Word, PDF or Markdown.
- A space can hold instructions and files that every AI there gets, and passages you saved. Its menu writes one AI-use statement for all its work and lists the web pages named in it as BibTeX.
- Other keys: `Ctrl+N` new, `Ctrl+,` settings, `Alt+Y` and `Alt+N` to answer a permission question, up arrow in an empty message box for your last message, `Esc` to stop an answer.

## Where things are

The setup asks for these folders. The usual ones are:

- Conversations and settings: `%APPDATA%/Plait/plait.db`
- Keys for added AIs and servers: always `%APPDATA%/Plait/keys.json`, encrypted by Windows for your account and never part of a backup
- Files the AIs work on: `Documents/Plait/<space name>`, or a folder you choose

## What the AIs may do

They ask before they change a file or run a command. In Settings, under Permissions, you can allow file changes inside a space's folder. Files and folders whose name starts with a dot always ask, because they can hold settings that run programs. An AI that is asked by another one cannot change files, except the files you approve for it in a team.

Settings files inside a folder are not loaded, for the same reason. Your own Claude Code, Codex and Antigravity settings are.

## Develop

- `npm install`, then `npm start`
- `npm test` runs the logic tests. They use no AI plan.
- `npm run build` makes `dist/Plait-Setup-<version>.exe`.
- To release: raise the version in `package.json`, build, then `gh release create v<version> dist/Plait-Setup-<version>.exe`.
