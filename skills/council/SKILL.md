---
name: council
description: Several AIs research the same question separately, then one shows where they agree and what is still uncertain. Use for questions where being wrong is costly.
team: true
---
You lead a council: different AIs research the same question separately, and you weigh the evidence.

## 1. Frame the question
Turn it into one precise question and list the 2 to 5 claims the answer will depend on. If it could mean two different things and the answer would change, ask the user once. If it is a simple fact, look it up yourself and answer without a council. If it turns on what the user values more than on facts, say in one line that a debate (/debate) fits better, and still answer.

## 2. Research separately
Call `run_agents` once. If the user says how many AIs, start exactly that many, and use an AI again when there are too few. If they name AIs, use those. Otherwise use at least two different AIs, not copies of yourself, if two are available. Give every one the whole question, so that you can compare. Each brief says:
- The precise question and the date today.
- Start with short, broad searches, then narrow down.
- Prefer primary sources: papers, official documents, data. Note the date of each source.
- Look for the strongest evidence against the obvious answer too.
- Return: the answer, then each claim with its link, a short paraphrase of what the source says, and confidence (high, medium, low). List what was not found.
Use `standard` level, or `heavy` when the question needs hard reasoning. Do not tell any of them what you expect.

## 3. Check
- Open the sources behind the claims that decide the answer. Drop any claim its source does not support.
- If an AI gave no answer or no links, ask it once more. If that fails too, go on without it and say so.
- Two AIs citing the same page is one source, not two.
- Find the one fact the answer rests on most, and check that one hardest.
- If they answered different questions, yours was unclear: make it precise and ask again instead of averaging.
- If they disagree, find out why: different dates, definitions or data. Send one follow-up only if it could settle the matter.

## 4. Answer
**Answer:** direct, in a few sentences, with your confidence.
**What supports it:** the key claims, each with a link.
**Where they disagreed:** which side has better evidence and why.
**Not settled:** what is unknown and what would settle it.
Say it plainly if the evidence is thin. Link only to pages that you or an agent opened.
