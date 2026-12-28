# Using Plait

What each part of Plait does. To install it, see [the download page](https://github.com/chuakhaiyi/plait-site#readme).

## Updates

Plait looks for a new release when it opens and once a day, and installs it when you quit. You can turn this off or check yourself in Settings, under About. Updates come from the public repository `chuakhaiyi/plait-site`, so no GitHub account is needed. Plait checks each download against the fingerprint GitHub gives for it.

## Writing a message

- **Skills, links and code** each look different while you type. `Ctrl` and a click opens a link.
- **Lists go on by themselves:** numbers, letters, roman numerals, dashes and dots. A sentence that ends in "iv." stays a sentence. `Enter` on an empty item ends the list.
- Inside a list or a code block, `Enter` starts a new line. `Ctrl+Enter` always sends.
- **A long paste becomes a card,** from 25 lines or 2,000 characters. Click the card to read it. `Ctrl+Shift+V` pastes the text into the message instead.

## Pages and files

- **Pages:** when you ask for an essay, a report or something else to keep, the AI writes a page. It opens beside the chat, where you can read and edit it, go back to an earlier version and see what changed. Save it as Word, PDF, Markdown or text when you need a file. The AI makes a real PDF or Word file only when you ask for one.
- **Files:** click a file to open it beside the chat: PDF, Word, Excel, tables, web pages, pictures, Markdown and code. Word files are shown without their page layout, headers and footnotes.
- A web page opened this way runs closed off: it cannot reach the internet, your files or Plait. Pictures it loads from the web are therefore missing.

## The memory of a space

Each space remembers what is in its folder and its conversations, and how they are linked. An AI that joins gets the few places that fit your message, and can look up more instead of reading the whole folder again. It can also keep a lasting decision as a note. You see each note when it is made, and can take it back.

- **See it:** open a space and click "This space remembers…". Files, chats, notes and web sources are points in depth. Turn it, search it, or find how two points are linked. What an AI looked up lights up in its colour.
- **What it keeps:** a small index of words and places on your computer, plus the text of PDFs and a line or two about each question you asked. Other text is read from the files when it is needed. Files that look like they hold passwords or keys are left out, and so is everything in a home folder or a whole drive.
- **What an AI sees:** short pieces of that space's files and other chats, without asking you each time. They go to the company of the AI you are using. To stop this for a space, open "What every AI should know here" and turn its memory off. Notes are kept until you remove them.

## Skills, plugins and servers

Type `/` in a message.

- `/swarm`: one AI splits a big task and leads the others. It carries on while they work, and each report comes back by itself. Each agent can write only the files it was given and cannot run commands. Simple parts go to a small model and hard parts to a strong one. It can also let several AIs make the same thing and merge the best parts, and it retries a part that failed. You approve the team first.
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

- Answers come with highlights, callouts, steps and tables you can sort by clicking a heading. Long ones get an outline.
- Formulas in LaTeX are drawn, and every code block has a copy button. Copying an answer keeps its formatting in Word and similar programs.
- Before an AI changes a file, you see the lines it changes. After each answer you see which files changed and can undo it. Undo only touches files that Plait saw the AI write. Files that may be yours or another conversation's are listed, but left alone.
- `Ctrl+K` finds a word in any conversation and opens it at that place. `Ctrl+F` searches the open one.
- Drag a conversation or a synced chat onto a space in the sidebar to move it there, or onto **New space**. `Esc` puts it back. The menu you get by right-clicking it does the same.
- Conversations and whole spaces can be saved as Word, PDF or Markdown.
- A space can hold instructions and files that every AI there gets, and passages you saved. Its menu writes one AI-use statement for all its work and lists the web pages named in it as BibTeX.
- Other keys: `Ctrl+N` new, `Ctrl+,` settings, `Alt+Y` and `Alt+N` to answer a permission question, up arrow in an empty message box for your last message, `Esc` to stop an answer.

## Long and unattended work

- **Send while it works:** the AI reads your message at its next step and carries on with it in mind. If it finishes first, your message goes next. Skills, commands, messages for another AI and AIs you added yourself wait until the answer is done. An empty message box stops the answer.
- **Ask on the side:** `/btw` and a question gets an answer from a second copy of the AI while the first keeps working. `/btw @gemini …` asks another AI. It uses a little of your plan.
- **Deleted chats:** a chat you delete moves to Deleted chats in the sidebar. Restore it there, or delete it permanently. Files the AIs made stay in their folder.
- **Recall & edit:** opens your last message for editing. The AI stops, and nothing in the chat changes until you send. Sending replaces the answer, and `Esc` or Cancel leaves the chat as it was. Files the answer changed stay unless you undo them first, and the next answer is told about them.
- **Notifications:** Settings, Notifications has switches for all of them, for finished chats, for Windows banners and for the sound. If only the taskbar glows, Windows is holding the banner back. Open Windows Settings, System, Notifications, and look at “Turn on do not disturb automatically”.
- **Check after changes:** in a space, open "What every AI should know here" and enter a command such as `npm test`. The AIs can run it, after asking you, and see the real result. If you let it run without asking, Plait runs it after every change and gives a failure back to the AI once. The command runs code the AI has just written, with your rights, so allow this only for projects you trust.
- **When a limit resets:** the "is out" card can continue the work by itself, as long as Plait is open.
- **When something breaks:** a short fault is tried again in the same session. A cut answer is marked and can be continued, also after Plait was closed.
- **Handing over:** the next AI gets what you asked for from the start, the last failures, the state of the check and the newest messages.
- **Free models:** Settings, Your AIs, Add another AI. **OpenCode** needs [its program](https://opencode.ai/download) on your computer and no key. **OpenRouter** needs a free account and key, and allows 50 requests a day without credit. Ollama and LM Studio run on your own computer. Each model in the list says what it costs and whether it may learn from your messages, as its maker describes it. Plait never picks a paid model for you there. Free models can change or end at any time. OpenCode's free models chat, change files and work as agents of a team, but its service refuses them short questions on the side, such as `/btw`, `@opencode` and `/compare`.
- **OpenCode asks first,** like the others: Plait gives it rules of its own, and does not load OpenCode's plugins or the settings inside a folder.
- **Small models:** long conversations with an AI you added are shortened to fit the room its model has.

The reasons and the sources are in [AI agent harness design](../reports/AI%20agent%20harness%20design.md).

## Where things are

The setup asks for these folders. The usual ones are:

- Conversations and settings: `%APPDATA%/Plait/plait.db`
- The memory of each space: `memory`, next to `plait.db`. Notes are also part of a backup
- Keys for added AIs and servers: always `%APPDATA%/Plait/keys.json`, encrypted by Windows for your account and never part of a backup
- Files the AIs work on: `Documents/Plait/<space name>`, or a folder you choose

## What the AIs may do

They ask before they change a file or run a command. In Settings, under Permissions, you can allow file changes inside a space's folder. Files and folders whose name starts with a dot always ask, because they can hold settings that run programs. An AI that is asked by another one cannot change files, except the files you approve for it in a team.

Settings files inside a folder are not loaded, for the same reason. Your own Claude Code, Codex and Antigravity settings are.
