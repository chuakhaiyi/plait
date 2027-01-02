# Using Plait

What each part of Plait does. To install it, see [the download page](https://github.com/chuakhaiyi/plait-site#readme).

## Updates

Plait looks for a new release when it opens and once a day, and installs it when you quit. You can turn this off or check yourself in Settings, under About. Plait keeps Claude Code, Codex and the Antigravity CLI up to date too: once a day, while no AI works and the program is not in use elsewhere. If a new version does not start, Plait puts the program in again. A version with a new first number waits until Plait works with it. Updates come from the public repository `chuakhaiyi/plait-site`, so no GitHub account is needed. Plait checks each download against the fingerprint GitHub gives for it.

## Signing in to your AIs

The first screen asks which AIs you use. **Sign in** opens the maker's own page in your browser. If the program Plait needs is missing, **Install** gets it from the maker's own installer, or with winget, Windows' installer, if that does not work. Plait then starts the program to see that it really works. **Repair** appears when a program is there but broken. If ChatGPT's page cannot get back to Plait, **Use a code** signs you in with a short code instead. You find the same buttons later in Settings, under Your AIs.

## Writing a message

- **Skills, links and code** each look different while you type. `Ctrl` and a click opens a link.
- **Lists go on by themselves:** numbers, letters, roman numerals, dashes and dots. A sentence that ends in "iv." stays a sentence. `Enter` on an empty item ends the list.
- Inside a list or a code block, `Enter` starts a new line. `Ctrl+Enter` always sends.
- **A long paste becomes a card,** from 25 lines or 2,000 characters. Click the card to read it. `Ctrl+Shift+V` pastes the text into the message instead.

## Pages and files

- **Pages:** when you ask for an essay, a report or something else to keep, the AI writes a page. It opens beside the chat, where you can read and edit it, go back to an earlier version and see what changed. Save it as Word, PDF, Markdown or text when you need a file. The AI makes a real PDF or Word file only when you ask for one.
- **Pictures in a chat:** screenshots and pictures an AI looks at, makes or changes hang on a cord in the chat as small prints. Click one to see it large, use the arrows for the others, and scroll to zoom. Pictures from the web stay links, so no website learns what you read.
- **Files:** click a file to open it beside the chat: PDF, Word, Excel, tables, web pages, pictures, Markdown and code. Word files are shown without their page layout, headers and footnotes.
- A web page opened this way runs closed off: it cannot reach the internet, your files or Plait. Pictures it loads from the web are therefore missing.

## The board, and a goal for a space

Write what you want in any chat. When the work is long and its steps build on each other, the AI splits it into jobs. Each job runs in a chat of its own that you can open, read and write to, and the board on the page of the space shows them all.

For something that takes days, press **Set a goal** on the board and say what you want to reach. That opens a chat which sees every chat in the space. It answers small things itself and gives bigger work out as jobs. Until 1.20.1 this was called the coordinator.

- **The board** on the page of the space shows what is at work, what needs a look, what is ready and what comes next. Questions from any chat in the space can be answered there too.
- **Plait keeps the board, not an AI.** It starts jobs in the right order, never two on the same listed files, and only as many at once as you allow. While jobs run, the chat that asked for them uses nothing. When all of them have ended it gets the reports in one message.
- **Reports are checked.** Plait compares what an AI says with the files that really changed and with the check of the space. A job that was to change files and changed none, or whose check failed, cannot be accepted by the AI. You can still accept it.
- **Any of your AIs can do a job.** Plait picks one by the kind of work and by what is left of each plan. When one reaches its limit, another goes on.
- **It cannot run away.** After four rounds by itself it waits for you. In the settings of the board you choose how many jobs run at once, how much of each plan is kept for you, and whether it goes on by itself at all. You can also turn the board off for that space.
- **You approve the jobs first**, unless you allowed AIs to ask each other without asking you. Inside a job the usual permissions apply. A question you do not answer never counts as yes.

### Jobs from the chat you are in

Write a long task in any chat, in a space or outside one. When its steps build on each other, the AI there splits it into jobs, and they start by themselves. Each one shows in your chat with its steps, and the reports come back there. That chat leads those jobs. The chat with the goal can see them, but cannot accept or stop them.

- **Do it here instead**, beside the jobs, stops them and has the AI in your chat do the work.
- **Only what you asked for starts by itself.** Jobs the AI thinks of later, when reports have come back, are shown on a card first. So are more than eight open jobs.
- **The usual permissions apply inside a job.** It asks before it changes files or runs commands, just as in your chat.
- **Other companies' AIs wait for your word.** While **AIs asking each other** is set to **Ask me**, jobs that start by themselves use only the AI of your chat. With **Always allow**, Plait picks the best one for each job, and another goes on when one reaches its limit.

In Settings, under **Working together**, you can choose **Ask me first** for a card with every job on it, or turn jobs off.

An AI decides by itself when to use jobs, so it can miss one. Say "make jobs of this" and it will.

### Reviewed by another AI

Turn on the eye beside a job, and an AI other than the one that wrote it reads the work before you get it. It only reads. What it finds goes back to the writer once, then it looks again, and then you decide. Plait never starts a third round by itself.

The line under the job shows how it went: **Write → Review, 2 findings → Fix → Review, clear → Your call**. If no second AI is free, the line says so and the job comes to you without a review.

In the settings of the board you choose when this happens: when you ask, when the AI thinks it matters, or for every job. A review takes longer and uses more of your plans. Keep it for work where a mistake costs you something, such as an essay you hand in.

### Routes

A route is a set of jobs in a known order. **Essay or report** finds sources, makes an outline, then writes a draft that is reviewed. Pick a route, say what it is about, and the jobs are on the board. When a board of your own went well, keep it as a route and use it again.

### When to use it

| Use | For |
|---|---|
| A normal chat | Anything. Long work in steps becomes jobs by itself |
| Threads | Side help inside one chat, such as finding sources or checking an answer |
| Set a goal | Something you come back to for days, with an overview of every chat in the space |

Good for work with several parts:

- **An assignment:** sources and an outline first, then the drafts side by side, then a check of every quote.
- **A feature with tests:** the page, the server part and the tests as separate jobs.
- **A comparison:** one job for each option, and a last one that puts them in a table.
- **A long clean-up:** many documents or a list of bugs, in batches.

For one question or a small fix, a normal chat is quicker: every job reads its own background first, so splitting small work uses more tokens.

## Who is doing what

This page in the sidebar covers every space. **Needs you** has the questions, the jobs that are your turn and the chats that stopped at a limit or an error. **Gone quiet** has the ones that gave no sign for three minutes. **At work** says what each AI does at this moment. You can stop a chat there or hand it to another AI, which gets what was said and done. A dot in the sidebar means that something waits for you.

## Where it goes

Open it from **Used today** in the plans panel. It shows the tokens of the last 7, 14 or 30 days by AI and by space, with the eight biggest chats, and how much went to threads and reviews.

## What has been tested

Jobs came in 1.19.0. They have run real jobs with Claude. Jobs by ChatGPT, Gemini and OpenCode, and a change of AI at a limit, have only been tested with simulated AIs, so start small and look over the result. Reviews and routes have only been tested with simulated AIs so far.

A job's file list is a promise that Plait checks afterwards, not a lock: a change outside it is shown on the board.

## The memory of a space

Each space remembers what is in its folder and its conversations, and how they are linked. An AI that joins gets the few places that fit your message, and can look up more instead of reading the whole folder again. It can also keep a lasting decision as a note. You see each note when it is made, and can take it back.

- **See it:** open a space and click "This space remembers…". Files, chats, notes and web sources are points in depth. Turn it, search it, or find how two points are linked. What an AI looked up lights up in its colour.
- **It keeps up:** while a space is open, or an AI works in it, a file you save or delete is known within a second or two. Windows tells Plait what changed, so nothing is searched in the background.
- **What it keeps:** a small index of words and places on your computer, plus the text of PDFs and a line or two about each question you asked. Other text is read from the files when it is needed. It takes up to 100,000 files for each space. Files that look like they hold passwords or keys are left out, and so is everything in a home folder or a whole drive.
- **It is used by itself:** for every message Plait looks in the memory first and gives the AI what fits, also late in a long chat and from that chat's own beginning. It is a line or two, most often under 50 tokens. When nothing fits, nothing is added, and the same place is not given again soon after. "Looked in the memory" in the chat shows when something was found. The AI can also search further by itself.
- **Threads and reviewers can search it too,** while they work. They cannot save notes. That stays with the main chat.
- **It notices doubles:** before an answer ends, Plait compares what the AI wrote with what is there already, on your computer and without an AI. For code it looks for functions the folder has already. For essays, notes and reports it looks for paragraphs that stand nearly word for word in the same document, in another file (Word, PDF, Markdown or text) or on a page of another conversation in the space. If it finds one, the AI gets one more turn to use the existing code, write the paragraph anew or mark it as a quotation, or to say why both are needed. Text you gave in the chat, quotations, short paragraphs, and documents that are mostly the same, such as a new version, are left alone. It is no plagiarism check: it does not look on the internet and misses text that was reworded a lot. Automations skip this.
- **What an AI sees:** short pieces of that space's files and other chats, without asking you each time. They go to the company of the AI you are using. To stop this for a space, open "What every AI should know here" and turn its memory off. Notes are kept until you remove them.

## Skills, plugins and servers

Type `/` in a message.

- `/swarm`: one AI splits a big task and leads the others. It carries on while they work, and each report comes back by itself. Each agent can write only the files it was given and cannot run commands. Simple parts go to a small model and hard parts to a strong one. It can also let several AIs make the same thing and merge the best parts, and it retries a part that failed. You approve the team first.
- `/debate`: for a choice or a claim that sensible people disagree on. Plait names the two sides, and two AIs argue one each. They write their openings without seeing each other, then answer each other once. The AI of the chat judges without names, opens the sources that matter, and may say that it depends or that the evidence is thin. The whole debate stays in a card above the verdict: each AI is a strand, the strands cross when they answer each other, and they are tied together at the judge. Press any two to read them side by side. In `/compare`, `/review`, `/council` and `/swarm` the AIs work side by side and never answer each other, so their strands do not cross: each parts from the chat and is tied in at the AI that judges or leads. Two debaters is the usual number, and you can ask for up to eight (see below). With more, each gets a position of its own when the question has enough of them, and otherwise they share sides. A debate of two takes about six answers and each further debater adds two, so it only runs when you ask. If the question has one clear answer, there is no debate and you just get the answer.
- `/compare` and `/review`: other AIs answer the same question, or check the last answer. Under a long answer, or one that changed files, **Have it reviewed** does the same as `/review`.
- **Review answers by itself:** off at first, in Settings, Working together. With **Changed files**, two other AIs look at every answer that changed files or made a page. **Files and research** adds longer answers built on web sources. If they find nothing, one line says so. If they find something, the AI of the chat checks each point and changes no files before you say so. Jobs and automations are not part of this, and an AI with less than 15% left is not used.
- `@name question`: asks one other AI on the side.
- `/automation`: turns a sentence into work that repeats by itself.
- `/council`, `/explain`, `/quiz`, and your own.
- **Without the slash:** you can also just say it, in any language. "Test me on chapter 3" uses quiz, "let other AIs check your answer" uses review, "let two AIs argue about it" uses debate. The step shows which skill it took. It works for your own skills too, by what their description says. Turn it off in Settings, Skills.

**How many AIs:** say it in your own words ("let 4 AIs fight about this") or after the command: `/debate 3 AIs: Mac, Windows or Linux?`, `/compare 5 AIs: …`, `/review 3`, `/swarm 4 agents …`. Name them with `/debate @chatgpt @gemini`, or repeat one with `/debate 3 Claudes: …`. When you ask for more than you have connected, an AI takes several places, and the copies do not see each other. The most is 8. Without a number, `/debate` and `/review` use two AIs and `/compare` uses all of them. Each AI uses its own plan, so more of them cost more.

You need not know the commands: ask in plain words, in any language, and the AI sees which skill you mean from the whole message. One word such as "fight" or "check" is not enough.

Plain words work too, at the start of a message. "Team up with Gemini and ChatGPT to…" starts a team of the AIs you name, and "ask ChatGPT about…" or "communicate with ChatGPT to…" goes to that AI. If you name one that is not connected, Plait says so.

## Your apps

Plugins and tools, All AIs, lists apps such as Notion, Canva, Todoist and GitHub. Press **Connect**, sign in in your browser, and every AI in Plait can work with that app.

- **You do not have to prepare anything.** When an AI needs an app that is not connected, a card appears in the chat. Connect it there and the answer goes on. "Not now" is remembered for that space until you ask for the app yourself.
- **Each use asks first,** and you see what is sent. What the AI reads there goes to the company of that AI. With full access turned on, it does not ask.
- **Threads can use your connected apps too.** The question names the thread, and "Allow this tool in this thread" counts for that one only. Reviewers and questions on the side get no apps, and only the main chat can connect one.
- **GitHub** signs in through GitHub's own program, which Plait can install. You type a short code on GitHub's page. Git on your computer can use that sign-in too.
- **Gmail, Google Drive, Google Calendar, Slack, Trello and Asana** do not let a new app sign in by itself. Zapier can reach them, with an account and limits of its own. Figma can only be added to Claude or ChatGPT, in their own tab.
- **Disconnect** deletes the sign-in on your computer. It is never part of a backup.

## Changing what your AIs can use

Open **Plugins and tools** to change what your AIs can use:

- **All AIs:** connect apps, let AIs use the computer, edit or write skills, add one from a folder or GitHub, and add MCP servers. Plait runs these servers itself, so they also work with AIs you connected.
- **Claude, ChatGPT, Gemini:** add, remove and set up the plugins and servers of that AI's own program. These changes also apply outside Plait.

Every AI can open web pages. Seeing your screen is off until you turn it on in Settings, under Permissions, and then asks each time. Controlling the computer is off until you set it up, see below.

### Letting AIs use the computer

Under **Plugins and tools, All AIs, Using the computer** (also in Settings, Permissions) you can add three things. **Set up** downloads the tool, and Node.js or uv if you agree. Every AI in Plait can then use it.

| Choice | What it does | Made by |
|---|---|---|
| A browser window of its own | Opens a separate window in Edge, Chrome or a browser like them, clicks, types and fills in forms | Microsoft (Playwright) |
| Your own browser | Works in Chrome or Edge with the accounts you are signed in to. Needs the Playwright Extension | Microsoft (Playwright) |
| Windows programs | Sees your screen, and clicks and types in programs such as Excel | CursorTouch (Windows-MCP) |

- **Asking:** an AI asks before it starts. "Allow all its steps in this work" saves you from answering every click. With No guardrails it does not ask. Stop ends it.
- **Risk:** a web page or file can hold text that tries to trick an AI. Close anything private first, and do not leave it alone with payments or messages.
- **Left out:** the parts of these tools that run commands or change files and the registry, because the AIs have ways for that which show you each step.

**An app that is not in the list:** press **Add an app** and paste the address the app gives for AIs, often called its MCP address. You sign in in your browser, and all your AIs can use it.

## Automations

An automation is work that Plait starts by itself. Each one is a line you read from left to right: when it runs, which AI does what, and where the answer lands. Press any part of the line to change it.

- **Make one:** say it in the Automations tab, or in any chat, to any AI: "Every weekday at 8, let Gemini find the news and Claude sum it up." You see every step and confirm before it is saved. "Repeat this" in a conversation's menu turns its messages into steps.
- **When:** on chosen days, every few hours, once, or only when you press Run.
- **Steps:** up to six, each with its own AI. Each step sees the answers before it, and a step can start with a skill such as `/council`. From the second run on, it is also given the last answer, so that it can report what is new.
- **If an AI is out:** another one that suits the work does its part, and your order decides between equals. An AI on your own computer is never replaced, because you may have chosen it to keep things private.
- **Permissions stay the same.** A step that needs your yes waits for it and notifies you. "Always allow" holds for later runs of that automation until you change its steps, and its menu can take it back.
- **A command that never ends** does not hold an automation up. While it only waits, Plait stops a command that printed nothing new for 30 minutes, or that has run for 3 hours. The AI then finishes without it and says so. If that happens a third time in one step, or the command does not end, the run ends with an error.
- **Plait must be running.** Closing the window keeps it by the clock, where automations carry on. You can turn this off in Settings, under About. A run missed while Plait was not running happens once when it starts.

An automation cannot make or change other automations. After restoring a backup, all of them are off.

## Reading and keeping answers

- Answers come with highlights, callouts, steps and tables you can sort by clicking a heading. Long ones get an outline.
- Formulas in LaTeX are drawn, and every code block and quoted prompt has a copy button. Copying an answer keeps its formatting in Word and similar programs.
- Before an AI changes a file, you see the lines it changes. After each answer you see which files changed and can undo it. Undo only touches files that Plait saw the AI write. Files that may be yours or another conversation's are listed, but left alone.
- **Mention something:** select text in the chat or in a file open beside it, and press **Mention in the message**. Or right-click a file's name. It becomes a small tag in the message box, and the AI gets the whole passage or the file's place. Click a tag to take it away. In the sent message, click one to read the passage.
- `Ctrl+K` finds a word in any conversation and opens it at that place. `Ctrl+F` searches the open one.
- Drag a conversation or a synced chat onto a space in the sidebar to move it there, or onto **New space**. `Esc` puts it back. The menu you get by right-clicking it does the same.
- **Icon and colour of a space:** open its menu in the sidebar. Press the icon beside the name to choose from 72, by kind or by name, and drag the bar for the colour.
- **Rename or delete a label:** press its heading on the page of a space, or the pen or bin beside it in the label menu of a chat. It changes in every space. A name that exists already joins the two labels. Deleting keeps the chats, which only lose the label.
- Conversations and whole spaces can be saved as Word, PDF or Markdown.
- A space can hold instructions and files that every AI there gets, and passages you saved. Its menu writes one AI-use statement for all its work and lists the web pages named in it as BibTeX.
- Other keys: `Ctrl+N` new, `Ctrl+,` settings, `Alt+Y` and `Alt+N` to answer a permission question, up arrow in an empty message box for your last message, `Esc` to stop an answer.

## Long and unattended work

- **Send while it works:** the AI reads your message at its next step and carries on with it in mind. If it finishes first, your message goes next. While it waits you can take it back with the pen to change it, or with the cross. ChatGPT and Gemini cannot give a message back, so Plait keeps it for six seconds before handing it over. Skills, commands, messages for another AI and messages for OpenCode wait until the answer is done. An empty message box stops the answer.
- **Threads stay and talk back:** a helper keeps its role after its report. When a later message is about its work, the AI passes it on, and that thread answers you right in the chat. This also works days later. When its AI reaches its limit, another one takes over the role, also halfway through a task or when you write to the thread yourself. It gets what was written, done and changed so far. With **AIs asking each other** on **Ask me**, only the AI of your chat takes over from a finished thread. An AI on your own computer is not replaced there. When you talk directly to a thread, it can send its conclusion straight to the main chat for you—or you can press **Send to main chat** under an answer the main AI does not know yet. Without that, it still gets the answer together with your next message in the main chat. Reports of tasks the main AI gave are always known to it, so they have no button. A new thread opens only for a different job, or when fresh eyes are the point, as in a check.
- **Which model does what (Plait Delegation):** Plait chooses the AI and model by the kind of work, by how such work went before, and by what is left of each plan. Hard work gets the strongest model, sources and texts the middle one, and small steps and long reading a light one. The same rules hold for threads, jobs, readers of long files, reviews, debates and automations, and for who takes over when one fails. Plait learns from what it saw, such as a failed check, a review or an invented quote. A limit or a lost connection never counts against a model. When the AI of your chat runs out, your own order in Settings decides who is offered next. To choose yourself, name the model in your message, for example "use Sonnet 5.6 for this".
- **Long messages:** a long message of yours is cut off in the chat. Press **Show full message**, or the message itself, to read all of it.
- **Overview:** the button at the top right of a chat opens a panel beside it. It shows the threads at work and what each one is doing, the plan, the pages and files made here, the sources the AIs named (with **Cite these** for BibTeX), and who did what, with the AI-use statement. It opens by itself when an AI starts a thread. Close it and it stays closed in that chat. Each part folds.
- **Your messages:** the thin string at the left edge of a chat has a bead for each message you sent, in the colour of the AI that answered. It shows the nine around the place you read, which is lit, and the beads slide along as you scroll. Point at it to see all your messages, and press one to go there. `Alt+Up` and `Alt+Down` go from message to message.
- **Back to the newest:** when you are far up in a chat or an open thread, a button above the message box takes you down again, also with `Alt+End`. It says when an AI is at work, needs your answer or has answered since.
- **Commands in the background:** when an AI leaves a command running, such as a long build, the chat says what it waits for. You can write meanwhile and get an answer, and the AI goes on by itself when the command ends. This works with every AI. A server does not end by itself, so the answer is over without it and the server runs on. The overview shows what the command prints and can stop it. Stopping the whole answer stops its commands too.
- **Ask on the side:** `/btw` and a question gets an answer from a second copy of the AI while the first keeps working. `/btw @gemini …` asks another AI. It uses a little of your plan.
- **Deleted chats:** a chat you delete moves to Deleted chats in the sidebar. Restore it there, or delete it permanently. Files the AIs made stay in their folder.
- **Recall & edit:** opens your last message for editing. The AI stops, and nothing in the chat changes until you send. Sending replaces the answer, and `Esc` or Cancel leaves the chat as it was. Files the answer changed stay unless you undo them first, and the next answer is told about them.
- **Notifications:** Settings, Notifications has switches for all of them, for finished chats, for Windows banners and for the sound. If only the taskbar glows, Windows is holding the banner back. Open Windows Settings, System, Notifications, and look at “Turn on do not disturb automatically”.
- **Check after changes:** in a space, open "What every AI should know here" and enter a command such as `npm test`. The AIs can run it, after asking you, and see the real result. If you let it run without asking, Plait runs it after every change and gives a failure back to the AI once. The command runs code the AI has just written, with your rights, so allow this only for projects you trust.
- **When an AI runs out:** the chat shows a card with the next AI in your order, what it will be told, and when the first one is back. Press an AI on the "Left on your plans" line to see its figures. They are read again when they are older than a minute, and with **Check again**.
- **When a limit resets:** the "is out" card can continue the work by itself, as long as Plait is open.
- **When something breaks:** a short fault is tried again in the same session. A cut answer is marked and can be continued, also after Plait was closed.
- **Handing over:** the next AI gets the newest messages whole and short notes on the older ones: what you asked for and ruled out, how each answer ended, what is still open, the files, and older parts that fit your new message. Every older message keeps its number, and the AI can read it whole. The notes are made on your computer and cost no AI call.
- **What an AI holds:** the small folded cord in the message box, right of the `/` button, fills up as an AI holds more of the chat. The percentage appears after its first answer. Press it to see what takes the room, what the other AIs in the chat hold, and when Plait compacts.
- **Compacting:** when an AI holds about half of what fits, or 200,000 tokens, it goes on from the same notes in a fresh session. After an hour's rest it happens sooner, because the whole chat would be read again at full price. Your chat stays complete. Drag the knot to choose the point yourself, press **Compact now** or type `/compact`, or turn it off in Settings, under Working together. The AI programs also compact by themselves, much later. When one does, Plait gives it your own requests once more.
- **Small models read long files:** when the files of a message hold more than about 15,000 tokens of text together, small models read them first. Ten short PDFs count as much as one long one. Short files share a reader, and a long one gets its own or several. The AI of the chat gets notes for each file with page numbers, checks what matters in the original and answers. Plait compares the quotes with the text itself and says when one is not word for word. Files added again in the same chat are not read twice. Long web pages work the same way. For proofreading, translating, rewriting and code you want changed, the AI of the chat reads the original itself, and also when you write "read it yourself". Picture files and tables such as Excel are left to it too. With **AIs asking each other** on **Always allow**, any of your AIs can be a reader, so the text goes to their companies. Otherwise only a small model of the same AI reads, and an AI on your own computer never passes files on. It takes a little longer. Turn it off in Settings, under Working together.
- **Pictures, charts and handwriting in PDF, PowerPoint and Word files:** Plait looks at every page on your computer, without an AI, for pictures, drawings, diagrams, pen marks and scans, and for tables in a PDF. Such a page goes to an AI as a picture together with its typed text, so a page with both loses neither. Up to 10 such pages in a message go to the AI of the chat. More are shared between readers, 10 pages each, and the AI of the chat can then open up to 10 of them again in an answer. Only models that can look at pictures get them, whichever AIs you have connected. If none can, the AI is told to say what was left out. Charts and tables in PowerPoint and Word are given as their numbers and rows, so they need no picture. SmartArt is given as its words and as a drawing. A Word file has no fixed pages, so its pictures are numbered and their place is marked in the text. Shapes, arrows and pen marks of one paragraph are shown as one picture, and small icons and repeated logos are left out. Pictures of older types (EMF, WMF and TIFF) are drawn by Windows. The same reading is used for PDFs behind a link, for files attached to `/compare`, `/debate` and `/swarm`, for the memory of a space (words only), and when another AI goes on with a message that got no answer. The speaker notes of a presentation are read with their slide. The AI is told about what it could not see. Handwriting can be misread, so check names and numbers.
- **Threads by themselves:** for finding sources, ideas, checks, choices and big tasks, an AI splits the work over several helpers. Plait picks the AI and model for each part from the kind of work, what is left of each plan and how such parts went before. Threads of other AIs ask first, and you can allow them for the chat. Settings, under Working together, has Off, When it helps and Often.
- **Putting threads away:** point at a finished thread in the overview and press the spool, or press **Put away** below the list to do it for all finished ones. They stay in the chat, and the AI can still read them and give them work, so it need not open a new one. A thread that gets work comes back by itself. They are wound on the spool under the list: press it to see them and bring back one or all. Writing to one brings it back too.
- **Language of the app:** Settings, Look, Language has English, Bahasa Melayu and 简体中文. It changes at once. Your chats, and what the AIs answer, stay in the language they are in.
- **Left on your plans:** the line at the bottom left shows what is left for each AI that reports it. While it is folded, an AI with 15% or less comes first. The small arrow opens it, in your own order from Settings.
- **Chats from the websites:** claude.ai, chatgpt.com and gemini.google.com offer no sync, but each gives you a file with your chats. Synced chats shows you how to get it, looks for it in Downloads if you start there, and brings the chats in. A newer file updates the same chats.
- **Free models:** Settings, Your AIs, Add another AI. **OpenCode** needs its program, which Plait gets for you, and no key. **OpenRouter** needs a free account and key, and allows 50 requests a day without credit. Ollama and LM Studio run on your own computer. Each model in the list says what it costs and whether it may learn from your messages, as its maker describes it. Plait never picks a paid model for you there. Free models can change or end at any time. OpenCode's free models chat, change files and work as agents of a team, but its service refuses them short questions on the side, such as `/btw`, `@opencode` and `/compare`.
- **OpenCode asks first,** like the others: Plait gives it rules of its own, and does not load OpenCode's plugins or the settings inside a folder.
- **AIs with a key or on your own computer:** Plait gives them what the big programs have built in. They can search, read and change files in the working folder (PDF, Word and PowerPoint are read too), run PowerShell commands, look at pictures if the model can see, ask you and other AIs, and carry on until the work is done. Changes and commands ask first, like everywhere else.
- **Which model they use:** Auto takes a model that can chat and use tools. Choose another under Settings, Your AIs. If a model turns out not to chat, Plait uses the next one and says so.
- **What else those AIs can do:** search the web, show a plan of their steps, and keep a command such as a server running in the background. The Overview shows what it prints and has a stop button. At most 5 run in a chat, and they end when you stop them, delete the chat or close Plait. AIs connected through their own program (CLI) use their own tools for this. Only ChatGPT and OpenCode get background commands from Plait, because their own are lost when the answer ends. Plait asks you first, as these run outside ChatGPT's sandbox.
- **Web search:** DuckDuckGo works without a key, but sometimes turns automatic searches away. In Settings, Your AIs, Web search you can use a key from Tavily, Brave Search, Exa or Serper, or an address of your own such as SearXNG. Plait does one test search before it saves a key. If the service fails later, Plait says why and uses DuckDuckGo meanwhile, but never in place of your own address.
- **Keys without billing:** if a model is not in the free plan of a key, Plait takes one that is and says so.
- **Limits per minute:** free keys often allow little text per minute. Plait sends less at once and waits up to a minute and a half at a time. A limit for the day is shown as a limit, and you can hand the work on.
- **Small models:** when a long conversation no longer fits the room its model has, Plait lets the model write notes and go on from those. Small models still make more mistakes than large ones.
- **Symbols and colours:** Settings, Look, Your AIs. Every connected AI can have one of 36 symbols and any colour.

The reasons and the sources are in [AI agent harness design](../reports/AI%20agent%20harness%20design.md).

## Where things are

The setup offers three ways: the usual places, one folder that you pick for everything (Plait then makes `Program`, `Conversations` and `Files` inside it), or a folder for each. If you pick the same folder twice, Plait parts them for you. The usual ones are:

- Conversations and settings: `%APPDATA%/Plait/plait.db`
- The memory of each space: `memory`, next to `plait.db`. Notes are also part of a backup
- Keys for added AIs, servers and connected apps: always `%APPDATA%/Plait/keys.json`, encrypted by Windows for your account and never part of a backup
- Files the AIs work on: `Documents/Plait/<space name>`, or a folder you choose

## What the AIs may do

They ask before they change a file or run a command. In Settings, under Permissions, you can allow file changes inside a space's folder. Files and folders whose name starts with a dot always ask, because they can hold settings that run programs. An AI that is asked by another one cannot change files, except the files you approve for it in a team.

Settings files inside a folder are not loaded, for the same reason. Your own Claude Code, Codex and Antigravity settings are.
