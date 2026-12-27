# Plait: one desktop app for Claude, ChatGPT and Gemini

Research and design notes, updated 27 December 2026. The app is now built: see [README.md](README.md) to run it. The earlier draft is [plait-draft.html](plait-draft.html), and the first layout study is [mockup.html](mockup.html).

**The name.** A plait is several strands woven into one, which is what happens to a piece of work when more than one AI helps with it. A web search found no AI app with this name. Trademarks, domains and app stores have not been checked. People may say it as "plat" or "plate".

## The idea in one paragraph

You organize by your work, and the app remembers the AIs. Each space, such as a course or a project, holds pieces of work, such as an essay, a lab report or a bug fix. Each piece of work can contain stretches from several AIs, and a cord on every row shows which ones, in order. When an AI reaches its limit, the app offers the next one, shows you the brief it will send, and continues in the same piece of work.

## What already exists, and what does not

Continuing a chat on another AI is not new. [Morphy](https://www.appmorphy.com/docs/chats) does it for coding-style chats, and [AI Toolbox](https://www.ai-toolbox.co/chatgpt-management-and-productivity/continue-chatgpt-conversation-new-chat-2026) does it in the browser. Shared folders across AIs exist too.

We did not find these in the products we checked, which is not proof that nobody has them:

1. A page per assignment that shows which AI did which part, with the files.
2. An AI-use statement generated from the real record. Some universities ask for this. [Cambridge's humanities and social sciences template](https://www.cshss.cam.ac.uk/education/generative-artificial-intelligence-ai-and-scholarship/template-declaration-use-generative) asks for the tool, its version and the prompt.
3. A suggested next AI with the reason stated.
4. A handoff that carries an assignment's brief, sources, draft and deadline together.

Build the app around the first two. They answer your original problem, and handoff becomes more useful because of them.

## Design

The app opens like the AI apps you already use, with a message box. It gets organized around that, instead of asking you to organize first.

| What you need | What Plait does |
|---|---|
| Start quickly | Opens on "What are you working on?" and one message box. |
| Not have to file things | Suggests a space from what you type, and says which AI it would use and why. You can change both before sending. |
| Organize your own way | You create spaces and choose the name, icon, colour, order and starting AI. You write your own labels, and group a space by label, AI, due date or nothing. |
| Remember who helped | Every piece of work has a cord. The AI at work runs through the middle, and the strands cross when another takes over. |
| Get back into it | Home lists recent work with its next step, not only its title. |
| Not re-explain at a limit | An editable brief goes to the next AI, in the same conversation. |
| Answer your school | An AI-use statement is written from the record. What you checked and changed is left for you to write. |
| Know what is left | Percent of plan left and tokens used today for each AI, and tokens under every answer. Vendors do not publish how many tokens a plan holds, so "left" is a percentage. |

**Look.** The sidebar lies on the ground, the work sits on a raised sheet, and the message box floats above that. Depth shows what you can act on. Buttons rise on hover, sink when pressed and spring back. The main animation is the strands crossing at a handoff. There are light and dark versions, and motion is reduced when Windows asks for it.

**Colour.** The three AI colours mean "this AI" on cords, names and the send button. Space colours are your own choice and appear only on space icons.

**Icons.** All icons are drawn for Plait as cord: one line weight, with gaps where a line passes under another. Each AI has its own knot: a loop for Claude, two links for ChatGPT, a figure eight for Gemini. These are not the vendors' logos, whose use is restricted.

## Handoff

1. The app saves each message as it happens. An AI that has run out cannot write a summary, so the brief must not depend on it.
2. It keeps a brief up to date: goal, rules and deadline, what is done, where it stopped, decisions, next step, files.
3. At the limit, a card opens inside the work: "Claude is out until 14:20. Continue with ChatGPT?" You can edit the brief, and you see exactly which files will be sent.
4. You press Continue, or Wait. The strands cross and the new AI carries on.

**How it picks:** the first AI in your own order for this kind of work that has usage left and can open your files. That fits in one sentence, and evidence supports keeping it simple: [a 2026 benchmark](https://arxiv.org/abs/2601.07206) found that several automatic routers, including commercial ones, did not reliably beat a simple baseline.

**Why it asks first:** Morphy released automatic switching between AIs on 19 November 2026 and removed it three days later, giving no reason. Your work is also being sent to a second company, and one vendor may restrict automatic handoffs (see below).

**Quality:** expect some loss. [A study of handoffs in coding](https://arxiv.org/abs/2608.24358) found a cost and quality penalty when one model continues another's work. We found no equivalent study for essays.

## How it connects to your accounts

| AI | Route | Status |
|---|---|---|
| Claude | Run the official Claude Code program, which you sign in to yourself | You may sign in to the unmodified program with your own plan. Apps [may not offer Claude login](https://code.claude.com/docs/en/legal-and-compliance) or route other users' requests through their plans. |
| ChatGPT | [Sign in with ChatGPT](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt), or Codex | Open to open-source tools and personal local projects. Paid or hosted apps need approval. [Account rotation is banned](https://openai.com/policies/sign-in-with-chatgpt-terms/). |
| Gemini | Google's `agy` program | [The terms](https://antigravity.google/terms) allow another interface over the unmodified program. So does [Google's FAQ](https://antigravity.google/docs/faq). |

**The Google question, answered 27 December 2026.** Google's Antigravity FAQ says that running the unmodified program inside a third-party interface through the Agent Client Protocol is permitted, and so is calling it as a tool from another program. It does not permit using its login directly, using it as a raw model proxy, or sharing one plan between several people. Plait does none of these.

**Not possible:** reading your existing chats live from the Claude or ChatGPT websites. Their terms prohibit automated extraction. Old chats come in through each vendor's official export file instead. New work should start inside the app, because that is what the app can record.

**Plait is free and open source.** OpenAI opens this route to open-source tools. A paid version would need OpenAI's approval and a fresh check of the Claude and Google terms.

## Architecture

- **Shell:** Electron with plain JavaScript. The page has no direct access to files or programs, and AI output is cleaned before it is shown.
- **AI connection:** each vendor's own program, run in the background: `claude` (stream JSON), `codex app-server` and `agy acp`. Plait never sees a password or login token.
- **Plugins, MCP servers and skills:** they belong to each program, so they work in Plait without being set up again.
- **AIs asking each other:** Plait runs a small MCP server on this PC only (`src/hub.js`). It offers `ask_ai`, `search_work` and `read_work`. Each turn gets its own key, which stops working when the turn ends. An AI that is asked cannot ask another one, so there are no loops.
- **Switching:** each AI keeps its own session. When you switch, Plait sends only the messages that AI has not seen.
- **Storage:** one local SQLite file. No server and no Plait account.

## Plait's own commands

Plait does not copy `/research` and similar commands. Each AI already has them, and they appear in the same `/` menu. Plait adds only what one AI cannot do alone:

| Command | What it does |
|---|---|
| `@chatgpt question` or `/ask chatgpt question` | Asks another AI on the side, without handing the work over |
| `/compare question` | Every connected AI answers separately, then the current one weighs the answers |
| `/review` | Up to two other AIs look for mistakes, then the current one checks each finding |
| `/swarm task` | One AI leads the others. Each agent owns separate files, with a small or strong model to suit its part |
| `/council question` | Several AIs research the same question, then one shows where they agree |

How the skills are built follows published findings: [clear briefs and effort that fits the task](https://www.anthropic.com/engineering/multi-agent-research-system), [one review pass, because more rounds add false findings](https://arxiv.org/abs/2603.16244), [separate files for each coding agent](https://arxiv.org/abs/2606.00953), [shuffled answers without names, because judges favour a position](https://arxiv.org/abs/2406.07791), and [one step at a time when teaching](https://pmc.ncbi.nlm.nih.gov/articles/PMC12179260/).

## Not built yet

A week view, a mobile app, shared teams, and switching to another AI without asking.

## Risks

- **Terms can change.** All three vendors revised their position on this during 2026. Keep each connection replaceable.
- **Windows support for the shared protocol is rough.** There is an [open crash report](https://github.com/google-antigravity/antigravity-cli/issues/2810) for `agy`.
- **Course rules differ.** The statement is a draft for you to check, not proof that the use was allowed.

## Not verified

- A real usage limit. The limit card was tested with a made-up limit, because none of the three plans ran out.
- That you can answer "which AI helped me on this?" in a few seconds with this layout. Test it with ten of your real past assignments.
- The research on how people find old files was partly read from search extracts, not full papers.
- Morphy's features are taken from its own website. We did not install it.
