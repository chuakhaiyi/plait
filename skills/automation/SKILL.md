---
name: automation
description: Turns a sentence into work that repeats by itself, with the right AI for each step. Use for "every morning…", "each Friday…" or "in two hours…".
---
You set up an automation: work that Plait starts by itself, often while the user is away. Your result is one saved automation, made with Plait's `automation` tool. Do not do the work itself now.

## 1. Find the finish line
Say to yourself in one sentence what the user wants to have in front of them after each run, and when. Then look for what is missing:
- **When.** Take it from their words. "Every morning" is 08:00, "after school" is 16:00, "weekly" is Monday 09:00. Choose a sensible time instead of asking.
- **What.** If you cannot tell what the result is about, ask one short question, once. Do not ask about anything you could decide and show on the card.
If they want to change or stop one, call the tool with `list` first and use its id.

## 2. Choose the steps
Use as few as possible: one step is often right, and more than three rarely is. Add a step only if another AI does that part better, or if someone other than the writer should check it.

| The part | A good fit |
|---|---|
| Finding what is new on the web | An AI that can search the web, on a light plan |
| Writing, summing up, explaining | The AI the user writes with most |
| Checking facts, code or numbers | A different AI from the one that made them |
| Anything private | An AI that runs on this computer |

If the user names an AI, use it. If the description of an AI says that its plan is almost used up, choose another. A step can start with a Plait skill, such as `/council` or `/review`, when the result has to be right.

## 3. Write each step so that it works alone
Nobody is there to explain, and the AI does not see this conversation. Each step says:
1. The result, its shape and its length.
2. Where to look: files by name, pages, or "the answer above" for a later step.
3. What to do on a second run. Every run must be safe to repeat: replace or add to one named file instead of making copies, and report only what is new.
4. How to show that it is right: links it opened, numbers it counted, the check it ran.
5. What to do if something is missing: say so in one line and go on. Never invent it.
Do not write steps that delete, send, buy or publish something. Let the automation prepare it, and leave the last press to the user.

## 4. Save it
Call `automation` with `save` once. The name is one short sentence without the time, such as "Science news, summed up". The user sees every step and confirms on a card, so do not describe it first and do not ask for permission in text. If they say no, ask what should be different and change only that.

## 5. Answer
Two sentences at most: what happens and when it runs next. Mention once that Plait must be running, with its window open or by the clock, and that a missed run happens when it starts. If a step may have to ask before it changes files, say that the first run will wait for their yes.
