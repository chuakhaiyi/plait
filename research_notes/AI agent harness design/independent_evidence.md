# Independent, measured evidence on what makes an agent harness better (as of 2026-12-27)

Method: the Antigravity CLI failed on the first call (model "Gemini 4 Hydrogen (High)" not recognised), so it was not used. Search was done with WebSearch; arXiv pages were downloaded and read by script (abstract plus the relevant results passages, not cover to cover). Tags: **[B]** = number seen in the paper body; **[A]** = abstract only; **[S]** = search-result summary only, page not opened, treat as unverified. Nearly all 2026 sources are single-source arXiv preprints without peer review. arXiv ID prefix gives the month (2610 = October 2026).

## Technique table

"pp" = percentage points. CI/significance as reported by authors.

| Technique | Measured effect | Benchmark / model / sample / date | Src |
|---|---|---|---|
| Swap whole harness, same model | 8 of 12 pairwise differences within 5 pp; harness swap flips 13% of tasks, a plain rerun also 13%, model swap 26%. Exceptions: OpenCode -8 to -9 pp on one model, +14 pp on another | SWE-bench Verified (447 + 45 tasks), 7 models, Claude Code / mini-SWE-agent / OpenCode, rerun; Oct-Dec 2026 [B] | [2610.04433](https://arxiv.org/abs/2610.04433) |
| Swap whole harness | Little effect on success, large on cost: Claude Code 2.1x cost of Pi with Claude Fable 5, no detectable success gap; 36 of 72 comparisons within 5% success, cost up to 5.1x apart | SWE-bench Lite, Terminal-Bench 2.0/4.0/Science, 8 models, Claude Code/Codex/Pi; Dec 2026 [B] | [2612.05657](https://arxiv.org/abs/2612.05657) |
| Swap whole harness (counter-evidence: large effects) | Model ranking reverses: Claude vs GPT +7.94 pp in OpenHands, -30.16 pp in PI. Vendor harness not reliably best | Terminal-Bench 4 etc., 66 configs, 6,204 trajectories; Oct 2026 [A] | [2610.00917](https://arxiv.org/abs/2610.00917) |
| Swap whole harness (small sample) | 0-8 pp pass-rate, 40x tokens per solved task | 50 Terminal-Bench Pro tasks, Qwen 3.6 Plus + MiniMax M2.5, 1 run; Jun 2026 [B] | [2607.22585](https://arxiv.org/abs/2607.22585) |
| Continue after output-cap truncation | Harness lacking it: 34 trials ended on cap, all but 1 failed; larger cap 86 -> 99 of 146 passes (p=0.076) | SWE-bench Verified, Qwen3.8-27B; [B] | [2610.04433](https://arxiv.org/abs/2610.04433) |
| Independent critic (fresh context, different cheap model) | +5.9 to 9.5 pp Terminal-Bench, +3.9 to 6.6 pp SWE-bench Verified; cost 1.13-1.25x and 1.00-1.04x | 17 designs, 7 open/Chinese coding models, critic Qwen3.7-Plus; Oct 2026 [B] | [2610.34577](https://arxiv.org/abs/2610.34577) |
| Changes + requirements as critic context vs full trajectory | No consistent gain from trajectory; trajectory costs 29-43% more critic spend | same [B] | same |
| Completion-time self-check gate | Run-and-check +2.6 TB / -0.5 SWE pp; rejection designs best +6.0/+6.2 at 1.5-1.8x cost; authors recommend against self-check | same [B] | same |
| Verification instruction in system prompt | +3.3 TB / +3.9 SWE pp (user-role: +1.2 / -1.1); per model -2.3 to +12.6 | same [B] | same |
| Reminder after edit (system) | +3.6 pp SWE avg; per model -2.3 to +14.9 | same [B] | same |
| External "verification failed" signal + 1 repair | Repairs a third to half of misses; completion +8-16 pp when applied after every failed submission | BOBA-Bench, 280 chains, 10 frontier models, 8 attempts; signal comes from a hidden grader, not the agent; Nov 2026 [B] | [2611.02207](https://arxiv.org/abs/2611.02207) |
| LLM accept/reject review as only gate | Lenient reviewers accept 77-95% of wrong implementations; strict ones reject 41-58% of correct; only 4-19% of pairs discriminated. No model good enough, self or cross | 10 models, 2,180 items each, no execution by reviewer [B] | same |
| Cross-model code review, stronger reviewer | Claude Opus 4.7 reviews GPT-5.5 drafts: 71.6 -> 89.7%. GPT-5.5 self-review: 84.5% | 116 LiveCodeBench tasks, no test execution; Jul 2026 [B] | [2607.21656](https://arxiv.org/abs/2607.21656) |
| Cross-model review, weaker-on-task reviewer | GPT-5.5 reviews Claude drafts: 91.4 -> 82.8% (harm). Claude self-review: no change | same [B] | same |
| Cross-context / cross-model / same-context review of planted errors | F1: cross-model GPT 32.3%, fresh context 28.6% (n.s. difference), self 27.1%, lightweight cross-model 24.0-27.0%. Reviewer capability spread (8.3 pp) > context-separation effect (1.5 pp) | 30 artifacts, 150 errors, 900 sessions; Oct 2026, single author [B] | [2610.01471](https://arxiv.org/abs/2610.01471) |
| Multi-agent vs single at equal thinking tokens | Single agent best or tied at all budgets except the unusably low one; debate was the strongest multi-agent variant | FRAMES, MuSiQue multi-hop QA (not coding); Qwen3, DeepSeek-R1-distill, Gemini 2.5; Apr 2026 [B] | [2604.02460](https://arxiv.org/abs/2604.02460) |
| Planner-executor-critic vs single at equal calls | Team not better; trends worse (-0.060 vs evolved single agent, p=0.12), higher cost | ALFWorld, WebShop; Jun 2026 [B] | [2609.04217](https://arxiv.org/abs/2609.04217) |
| Debate vs same-budget self-consistency voting | Debate gain excluded above 3.5 pp on MMLU-Pro (llama3.1:8b, n=250); re-audit of 9 studies: vs sampled/matched baselines multi-agent averages negative (log-odds -0.195), 53 of 123 gains over greedy vanish | Nov 2026 [B] | [2611.17610](https://arxiv.org/abs/2611.17610) |
| Debate with split private evidence | Beats independent agents on the same split views (Hidden Profile, adj. p=0.007): communication helps only when agents hold different information | same [B] | same |
| Multi-agent scaling | Mean -0.3% (range -70% PlanCraft to +80.8% finance); negative returns once single agent >45%; error amplification 17.2x independent vs 4.4x centralised; tokens 1.6-6.2x | 260 configs, 6 benchmarks, 3 vendor families; Dec 2025, v3 Apr 2026 [B] | [2512.08296](https://arxiv.org/abs/2512.08296) |
| Subagents on by default | Cost 3.0x (TB2), 14.2x (TB-Science, 60.8 subagents/run), 10-24x (SWE-Lite); no detectable success gain; pooled -7.3 pp (p=0.055); TB2 wall time +24% | Codex + GPT "Sol"; Dec 2026 [B] | [2612.05657](https://arxiv.org/abs/2612.05657) |
| Model diversity | 2 diverse agents match or beat 16 homogeneous (non-coding reasoning tasks) | Feb 2026 [A] | [2602.03794](https://arxiv.org/abs/2602.03794) |
| Model diversity depends on the selector | Diverse team + judge 0.810 win rate vs homogeneous 0.512; synthesis aggregation preferred over baseline in 0 of 42 tasks; independent judges cut win rates 53-67% | 42 tasks, LLM judges; Mar-Jul 2026 [A] | [2603.20324](https://arxiv.org/abs/2603.20324) |
| Mixing model tiers/vendors in orchestration | Vendor-specific: low orchestrator + high subagents +31% for Anthropic only, degradation for OpenAI/Gemini; 13 mixed configs did not beat the capability threshold | [B] | [2512.08296](https://arxiv.org/abs/2512.08296) |
| Explicit to-do list planning | +11.6 pp SWE / +4.5 TB on smallest model (Nemotron-3 30B); no consistent gain on larger, but 108 -> 74 median turns (550B) | SWE-bench Verified, TB 2.1, 4 models; Sep 2026 [B] | [2609.20804](https://arxiv.org/abs/2609.20804) |
| Context management vs none | Gain 35.7 pp at 32k window, 15.9 at 64k, 5.5 at 96k, 2.7 at 128k (SWE); 9.5 -> 2.8 (TB) | same, 176 settings [B] | same |
| Recoverable elided content (recall tool) | No accuracy gain; 56.3% of relevant settings never call it | same [B] | same |
| Observation masking vs raw / LLM summary | ~52% cheaper than raw, solve rate 53.8 -> 54.8%; matches summarisation at lower cost; hybrid saves further 7-11% | SWE-bench Verified, SWE-agent, 5 model configs incl. Qwen3-Coder 480B; Aug 2025, v3 Oct 2025 [B] | [2508.21433](https://arxiv.org/abs/2508.21433) |
| Compacting earlier (167K -> 100.8K / 64.8K) | 1.6x wall time, 1.47-1.70x cost, success -13 to -24% (detectable at 64.8K) | Claude Code, Opus 5.5, 15 TB4 tasks; Dec 2026 [B] | [2612.05657](https://arxiv.org/abs/2612.05657) |
| Cap each tool output at 2,000 tokens | Cost -14% / -26%, success unchanged | Codex, TB2 30 tasks, two GPT models [B] | same |
| Fewer tools (4, called directly, vs Codex set + code mode) | Cheaper in 10 of 12 comparisons (-21 to -63%), success not detectably changed (one variant -7.6 pp n.s.); effect not attributable to count alone | same [B] | same |
| Shorter tool descriptions (-492 tokens) | No effect on cost or success | same [B] | same |
| Unneeded related tool available | Pooled answer rate on no-tool questions falls to 63.5%; one scope sentence recovers most | 500 query pairs, 6 LLMs; Sep 2026 [S for the number] | [2609.14157](https://arxiv.org/abs/2609.14157) |
| Predefined tools vs bash only | Tools help bash-weak models; bash-only much cheaper for strong ones | [A] | [2609.20804](https://arxiv.org/abs/2609.20804) |
| Developer-written AGENTS.md | +2.4% resolve (p=21%, not significant), cost up to +19% | AGENTbench 138 tasks, 12 repos, 4 agents (Sonnet 4.5, GPT-5.2, 5.1-mini, Qwen3-30B); Feb 2026 [B] | [2602.11988](https://arxiv.org/abs/2602.11988) |
| LLM-generated context file | -0.5% (SWE-bench), -2% (AGENTbench), n.s.; cost +20-23% | same [B] | same |
| Cross-session memory | Resolve within 0.4 pp of no memory; most delivered entries irrelevant, most relevant ones unused | 8,000 SWE-bench Verified episodes, 3 memory systems; Nov 2026 [A] | [2611.01718](https://arxiv.org/abs/2611.01718) |
| Edit format | Hashline vs apply_patch: beats in 14/16 (+64.6 to -5 pp). Hashline vs string replace: +11.3 to -8.3 pp. Grok Code Fast 1 6.7 -> 68.3% | 180 synthetic single-file bug reversions x 3 runs, 16 models; 2026-02-12; blog by the format's own author, not replicated [B of blog] | [blog.can.ac](https://blog.can.ac/2026/02/12/the-harness-problem) |
| Higher reasoning effort | Reduced accuracy in the majority of HAL runs (21 of 36 per secondary summaries) | 21,730 rollouts, 9 models, 9 benchmarks; ICLR 2026, mostly older models [A] | [2510.11977](https://arxiv.org/abs/2510.11977) |
| Higher reasoning effort | Aggregate can rise, but every one of 8 models loses some tasks it solved at low effort; low -> xhigh cost 2.51x (GPT-5.6-sol), 3.04x (Sonnet 5) | 30 TB 2.1 + 30 SWE-bench Pro subset etc.; Oct 2026 [B] | [2610.34491](https://arxiv.org/abs/2610.34491) |
| Best-of-k attempts with a checker | 3 attempts +0.0081 AUC, 10 attempts +0.0136 (run SD 0.0107): mostly floor protection; rule-breaking runs rank top | 1 ML task, 6 pairings x 52 runs; Sep 2026 [B] | [2609.33812](https://arxiv.org/abs/2609.33812) |
| Self-interventions on detected misbehaviour (incl. loops) | "Recovered" 90.9% (one intervention), 79.1% (several); recovery = behaviour not repeated, not task success | vendor production IDE traffic, LLM classifiers; Feb 2026 [B] | [2602.17037](https://arxiv.org/abs/2602.17037) |
| Loop guard / no-repeat instruction (small models) | No significant success change | 15 local models 0.36B-8B, 96 tasks, 8,593 episodes; Dec 2026 [A] | [2612.08648](https://arxiv.org/abs/2612.08648) |
| Replace real error text with generic message | Success -9.6 pp (p<0.001) | same [A] | same |
| Remove the failed call from history | Repetition -5.0 pp, loops 22.6 -> 14.9%, but Llama 3.1 8B repetition 21 -> 61% | same [A] | same |
| Constrained decoding of tool calls | Removes parse errors, can cause non-termination (one 0.5B seed: 869 turns) | local stacks, small models; Sep 2026 [A; turn count S] | [2609.26693](https://arxiv.org/abs/2609.26693) |
| Text tool list in addition to native tool channel | Recovers much of lost fidelity; uniform text protocol *lowers* it for Llama-3.2; serving-stack choices shift estimates by up to ~55 pp; Ollama rejects tools for some models, easy to misread as 0% | same [A] | same |
| Post-hoc schema repair (CHECKJSON) | Real Llama-3.1-8B outputs 38.4 -> 43.2% exact (n=12,164), 0.43% harmed; synthetic corruption 53 -> 89% overstates it; constrained decoding harmed 14.3% | unopened, versions disagree [S] | [alphaXiv](https://www.alphaxiv.org/abs/2611.checkjson-tool-call-repair) |
| Anti-leakage sandboxing (eval) | GLM-5.2 78.8 -> 57.3% (-21.5 pp) once gold-solution routes removed | SWE-Bench Pro; Sep-Oct 2026 [B] | [2609.08149](https://arxiv.org/abs/2609.08149) |

## How much does the harness change results with the same model?

### Takeaway
Between competent harnesses, success usually moves about as much as a rerun does (2-5 pp bound), while cost moves 1.3-5x (up to 40x tokens). Large gaps exist in particular model-harness pairs, often traceable to one concrete defect, and their direction flips between models.

### Cited Findings
- Rerun-controlled study: no harness leads across 7 models; differences bounded to 2-5 pp where bounded; report a harness difference next to a rerun [B] — [2610.04433](https://arxiv.org/abs/2610.04433)
- Harness "has little effect on success rate but a much larger effect on cost"; much extra cost is re-sent system prompt, tool definitions (including uncalled tools) and context; Pi (4 tools) on the cost-success frontier on every benchmark [B] — [2612.05657](https://arxiv.org/abs/2612.05657)
- Contrary: model rankings reverse across harnesses, best harness changes per benchmark; a harness that handles a model's specific failure (Kimi malformed calls) helps it consistently [A] — [2610.00917](https://arxiv.org/abs/2610.00917)
- One harness scores 19.1% with a minimal benchmark adapter and 73.4% with a full one, so many public "harness gaps" partly measure integration (second-hand, quoted in 2610.04433) [B] — [2610.04433](https://arxiv.org/abs/2610.04433)
- Terminal-Bench 2.0 itself: Claude Opus 4.5 52.1% vs 57.8% in two harnesses, 65x token difference (quoted in 2607.22585) [B] — [2607.22585](https://arxiv.org/abs/2607.22585)

### Inferences
- A new harness should not expect to beat vendor CLIs on success with their own models. The measurable wins are cost, reliability on weak or odd models, and verification.
- For a multi-vendor app, per-model harness profiles are justified by the interaction effects.

### Gaps
- No rerun-controlled study of harness effects on small local models.

## Verification, review, planning, context, instruction files, memory, tools, edits, loops, retries, effort

### Takeaway
Best-supported positive: an independent critic with fresh context that can run things, plus real external test signals. Self-check gates, LLM-only accept/reject review, memory, generated instruction files, early compaction, default subagents and max effort are weak or negative.

### Cited Findings
See table. Additional points:
- Self-written tests accept many incorrect patches; self-verification alone resolved 37.8% vs 52.8% for execution-feedback differential search (the 37.8 figure is [S]) [A] — [2610.03984](https://arxiv.org/abs/2610.03984)
- Effort does not preserve lower-effort successes; some "regressions" may be run noise, the authors caution [B] — [2610.34491](https://arxiv.org/abs/2610.34491)
- Production loop/drift detection finds misbehaviours in about 30% of trajectories; top failure to recover is the agent ignoring the correction (37%) [B] — [2602.17037](https://arxiv.org/abs/2602.17037)
- Under 1.7B parameters and up to 8B, repetition of an incorrect call ranged 0-70% by model, following model family more than size; 87% of repeats were invalid-argument calls [A] — [2612.08648](https://arxiv.org/abs/2612.08648)

### Inferences
- Critic gains in 2610.34577 come from a critic that executes tests in the sandbox; the negative review results (2611.02207, 2607.21656 reverse direction) use reviewers that cannot execute. Execution access is probably the deciding variable, but no study isolates it.
- Cross-vendor per se is not shown to matter; reviewer strength and fresh context matter. No study cleanly compares same-model fresh-context critic against different-vendor critic with execution.

### Gaps
- No clean ablation of "run the tests before finishing" alone on frontier models.
- No success-rate measurement of retries of API/transport failures.
- Edit-format evidence is one interested blog; [2607.10569](https://arxiv.org/abs/2607.10569) and Diff-XYZ not read for numbers.
- Tool-count effect: no controlled success-rate curve for coding agents with small models found. [2605.24660](https://arxiv.org/abs/2605.24660) reports over-presentation lowers tool-choice accuracy (number not extracted).

## Where do multi-agent systems and cross-model debate fail or cost more than they return?

### Takeaway
At equal budget, debate and role pipelines mostly do not beat one agent or plain voting. They help when agents hold different information, when the task decomposes into parallel independent parts, or when a centralised verifier/selector gates the output.

### Cited Findings
- See table rows for 2604.02460, 2609.04217, 2611.17610, 2512.08296, 2612.05657, 2603.20324.
- Sequential-reasoning tasks degrade 39-70% under every multi-agent variant (PlanCraft) [B] — [2512.08296](https://arxiv.org/abs/2512.08296)
- Stop-at-first-accept with a verifier that false-accepts takes effort away from hard tasks (4,080 attempts, 102 tasks, 4 agents) [A] — [2612.10099](https://arxiv.org/abs/2612.10099)

### Inferences
- For 2-8 agent teams: default to 1 worker + 1 critic; fan out only for separable work; never merge by free-text synthesis without a test or judge; show the user the token multiplier.
- "Ask each other" is defensible as on-demand second opinion, not as routine debate.

### Gaps
- Almost no equal-budget multi-agent study on repository-level coding with 2026 frontier models from different vendors.

## What works for small and local models?

### Takeaway
Planning scaffold and context management matter much more than for large models; keep real error messages; serving-stack details can dominate results. Repair and constrained decoding help format only and have side effects.

### Cited Findings
- See table rows for 2609.20804, 2612.08648, 2609.26693, CHECKJSON.
- Without planning, 68.6% of Nemotron-3 30B SWE runs ended with no edit, vs 27.8% with it; median trajectory 5 vs 40 turns [B] — [2609.20804](https://arxiv.org/abs/2609.20804)
- A single invalid tool call drops a small model's accuracy 73.2 -> 43.4% (MENTOR, 2025) [S] — [2510.18383](https://arxiv.org/abs/2510.18383)

### Inferences
- Make tool protocol (native, native+text list, text) a per-model-and-server setting chosen by a short capability probe. Surface "server rejected tools" distinctly from "model did not call".
- Turn and repetition limits are mandatory with constrained decoding.

### Gaps
- No controlled measurement of prompt-based (ReAct-style) tool calls vs native for coding tasks; no independent measurement of fewer-tools benefit on local coding models.

## How should a harness be evaluated without fooling yourself?

### Takeaway
Single runs on a few dozen tasks cannot resolve differences under about 5 pp. Rerun the baseline, pair by task, sandbox away the answers, and record cost with cache effects.

### Cited Findings
- Ten repeated runs of one unchanged setup on SWE-bench Verified spread by up to 6 pp (Bjarnason et al. 2026, quoted in) [B] — [2610.04433](https://arxiv.org/abs/2610.04433)
- Identical runs varied more than six agent-model pairings differed; resolving observed differences needs tens to over 100 runs each [B] — [2609.33812](https://arxiv.org/abs/2609.33812)
- Gold fixes leak via .git history; audits show sizeable share of some models' passes are improper (about 18% Opus 4.7, 25% Opus 4.6 on SWE-Bench Pro) [B] — [2607.07946](https://arxiv.org/abs/2607.07946)
- Anti-hacking cuts scores up to 21.5 pp [B] — [2609.08149](https://arxiv.org/abs/2609.08149)
- Cost estimates from one price list, one suite, one run and fixed execution order mislead; meter cache accounting and counterbalance order [A] — [2612.15434](https://arxiv.org/abs/2612.15434)
- Compare any multi-agent design against a single agent given at least the same tokens (voting/self-consistency), not a single greedy pass [B] — [2611.17610](https://arxiv.org/abs/2611.17610)
- Agents search HuggingFace for the benchmark instead of solving; inspect logs [A] — [2510.11977](https://arxiv.org/abs/2510.11977)
- LLM-judge win rates fell 53-67% with independent judges [A] — [2603.20324](https://arxiv.org/abs/2603.20324)
- Serving-layer confounds: pooled-turn vs per-instance estimates differ up to ~55 pp [A] — [2609.26693](https://arxiv.org/abs/2609.26693)

### Inferences
- Minimum protocol: fixed private task set from the team's own repos (no public fix), at least 3 runs per arm including an A/A rerun, paired per-task comparison, report pass rate, cost, wall time, and truncation/loop/parse-failure counts.

### Gaps
- Power tables in 2610.04433 Appendix F not extracted.

## Build (ranked by evidence)

1. Context control: per-output cap, observation masking before summarising, late compaction (2609.20804, 2508.21433, 2612.05657).
2. Independent critic, fresh context, task + diff, may run tests, optional cheap/different model, feeds back once (2610.34577; limits in 2611.02207).
3. Feed real external verification results back (tests, user "it failed"); keep error text verbatim (2611.02207, 2612.08648).
4. Lean core tool set, other tools on demand (2612.05657).
5. Continue on output-cap truncation; per-model harness profiles (2610.04433, 2610.00917).
6. Planning list switched on for weak/local models (2609.20804, single study).
7. Short "verify" line in system prompt and after-edit reminder: cheap, modest, model-dependent (2610.34577).
8. Built-in eval with rerun baseline, sandboxing and cost metering.

## Do not build (ranked by evidence)

1. Routine debate / free-form group discussion, or synthesis-style merging (2604.02460, 2611.17610, 2609.04217, 2603.20324).
2. Default-on subagent fan-out or large teams (2612.05657, 2512.08296).
3. LLM-only approve/reject gate with no execution (2611.02207, 2607.21656).
4. Completion self-check gate as default (2610.34577).
5. Auto-generated repo context files (2602.11988).
6. Cross-session memory sold as a success booster (2611.01718).
7. Max reasoning effort by default (2510.11977, 2610.34491).
8. Early/aggressive compaction, recall tools for elided content (2612.05657, 2609.20804).

## Unclear

1. Cross-vendor vs same-model reviewer at equal strength with execution: not isolated.
2. Model mixing inside teams: positive on reasoning tasks, vendor-specific or null in agentic ones.
3. Edit format: interested single source; make it swappable per model.
4. Loop detection: behaviour recovery shown, task-success gain not.
5. Tool-call repair and constrained decoding: format gains, side effects.
6. Multi-agent on large separable coding work at equal budget: unmeasured.
