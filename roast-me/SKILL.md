---
name: roast-me
description: Roast the user's prompting and agent instructions with receipts from their own past coding-agent sessions, then hand back fixes they can paste. Installs TraceQuest (viktor-com/tracequest), pulls the user's prompts out of those sessions (Claude Code, Codex, Cursor, OpenCode, Grok, Droid and more), has subagents analyse each trajectory (what was asked, what the agent did, where it went sideways and why), mines the evidence into recurring patterns, and delivers specific, receipt-backed advice on prompts and instruction files (AGENTS.md, CLAUDE.md, rules) as a cheeky, sassy roast. Works in any harness. Use when the user says "roast me", "roast my prompts", "how bad is my prompting", "critique how I talk to agents", or wants honest feedback on their agent instructions.
---

# Roast me

`/roast-me [window] [project] [heat]`

The user wants to hear what their agents would say about them if the agents were allowed to talk back. Their session history already says it: every vague brief, every "no, I meant…", every "continue", every rule in AGENTS.md the agent sailed past. Your job is to find those moments, prove them with quotes, and hand back fixes so good the user forgives the jokes.

The deliverable is a roast **with receipts**: every burn quotes a real prompt from a real session, names what it cost, and ends in a fix the user can paste today. A burn without a receipt is a guess. A burn without a fix is just mean. Cut both.

## Parameters

| Parameter | Default | Example override |
|-----------|---------|------------------|
| **Window** | last 30 days | `last week`, `90 days` |
| **Project** | all projects | `just the api repo` |
| **Heat** | `medium` | `mild`, `extra-crispy` |
| **Sample** | 24 sessions | `go deep: 40 sessions` |

Map the window to a TraceQuest age filter (`age:<7d`, `age:<30d`, `age:<90d`) and the project to `project:<folder name>`. Do not ask the user to confirm the defaults; start.

## Roles

You are the **orchestrator**. You install, collect, sample, write briefs, dispatch subagents, and deliver. You do not analyse trajectories yourself (unless the harness has no subagents, see below), and you never let the roast writer grade its own roast.

**Subagents, in any harness.** Use whatever your harness offers to run a fresh agent on a brief: a built-in subagent or task tool, a spawn or delegate command, or a headless CLI that reads a prompt from stdin or a file (for example `claude -p` or `codex exec`). Write every brief to a file and hand the subagent its path, so the brief is identical whatever runs it. Run the analysts in parallel when the harness allows it. If there is no way to start another agent, play each role yourself, one brief at a time: finish a brief, write its output file, then move on, and work from the files rather than from memory.

## 0. Install TraceQuest

```bash
tracequest --version
```

If that prints a version, skip to step 1. Otherwise:

1. Check `node --version` is 22.5 or newer and `git` exists. If Node is older, tell the user and stop; do not install Node yourself.
2. Clone outside the current project (next to it unless the user says otherwise):
   ```bash
   git clone https://github.com/viktor-com/tracequest.git ../tracequest
   cd ../tracequest && npm install && npm link
   ```
   If the clone already exists, `git -C ../tracequest pull --ff-only` and `npm install` there instead.
3. If `npm link` is not allowed, use `node <clone>/bin/tracequest.js` wherever this skill says `tracequest`.
4. Prove it works: `tracequest find --limit 1`. The first run builds the index and can take up to a minute.

TraceQuest reads session files the agents already write on this machine and makes no model calls. Nothing in this skill uploads anything: never run `tracequest share`.

## 1. Collect

Make a scratch folder outside the project, and keep every artifact there:

```bash
R="${TMPDIR:-/tmp}/roast-me/$(date +%Y%m%d-%H%M)"
mkdir -p "$R/sessions" "$R/briefs" "$R/analysis" "$R/instructions"
T="<this skill's folder>/scripts/trajectory.mjs"
```

Pull the numbers and the candidate pool. `-live:true` keeps the running session (this one) out:

```bash
tracequest insights "<project filter, or omit>" --days <7|30|90> --refresh --json > "$R/insights.json"
tracequest find "<age filter> <project filter> -live:true" --limit 150 --json > "$R/pool.json"
```

Export each candidate as messages and get a one-line profile of each:

```bash
for h in $(node -e 'for (const s of JSON.parse(require("fs").readFileSync(process.argv[1]))) console.log(s.sessionHash)' "$R/pool.json"); do
  tracequest messages "$h" --full > "$R/sessions/$h.json" 2>/dev/null || rm -f "$R/sessions/$h.json"
done
node "$T" stats "$R/sessions/"*.json > "$R/stats.tsv"
```

`stats.tsv` has, per session: model, `human_prompts` (user-typed turns), `meta` (harness-injected turns such as system reminders and interrupts), tool calls, tool errors, and the start of the first prompt. `node "$T" show <file>` prints the full trajectory in numbered turns; analysts use that, never the raw JSON.

Also collect the instruction files the agents were given: the current project's `AGENTS.md`, `CLAUDE.md`, `.cursor/rules/` and similar, and the user-global ones your harness loads (for example `~/.claude/CLAUDE.md`, `~/.codex/AGENTS.md`). Copy them to `$R/instructions/`. Read another project's instruction file only if you can find that project's folder; do not guess paths.

## 2. Sample

Pick the sample from `stats.tsv`, and write the chosen hashes to `$R/sample.txt`:

- Drop sessions with 0 `human_prompts`: no prompt, nothing to roast.
- Favour conversations (2+ human prompts): corrections and nudges live there.
- Include the sessions with the most tool errors, a few of the longest, and a few one-shot briefs.
- Spread across harnesses and projects: at most 4 sessions per project unless the user scoped one project.

**Templates.** If many first prompts start with the same text, that text is a template the user (or their tooling) prepends to every brief. Save one copy to `$R/instructions/prompt-template.md`. It is instruction guidance and gets reviewed once in step 4, not roasted again in every session.

**Agent-written briefs.** One-prompt sessions that open like "You are a worker on…" or "You are a cold reviewer…" were written by an orchestrator, usually one of the user's own skills. They count: that is the user's instruction guidance talking. Keep them to about a quarter of the sample so they do not crowd out the conversations.

**Thin corpus.** Fewer than 5 sessions with human prompts: say the sample is thin, roast what is there, and lower the confidence of every claim. Zero: stop and tell the user there is nothing to roast yet (a joke about it is allowed).

## 3. Trajectory analysis (parallel subagents)

Split the sample into batches of about 4 sessions. For each batch write `$R/briefs/analyst-<n>.md` with:

- the absolute paths of its session files and of `trajectory.mjs`, the `show` command, and `$R/instructions/` (so the analyst can see what the agent was told);
- the output path `$R/analysis/<n>.md` and the format below;
- the return contract: reply with one line, `<n>: <sessions done>, <top tag>`, and nothing else.

What the analyst does, per session: read the trajectory, find what the user wanted, and follow how the work went from prompt to outcome. Attribute every problem honestly. If the prompt was fine and the agent fumbled, that is `agent-fault`, not a user crime. Label who wrote each prompt: `human` if the user typed it, `orchestrator` if another agent did (it reports "iteration 4 accepted", talks about the user in the third person, or carries a brief another session wrote). Orchestrator words are the user's skills talking, never "you typed".

```markdown
## <hash> · <model> · <project>
- Goal: <what the user wanted, one line>
- Prompts: <turn> [human | orchestrator]: "<verbatim quote, ≤ 240 chars>" (the ones that matter, worst first)
- Trajectory: 3 to 6 bullets with turn numbers: where it went right, where it went sideways
- Outcome: landed | partial | derailed | abandoned | unclear
- Friction: <turn range>: <what happened>; cost: <turns, tool calls, errors>; blame: prompt | instructions | agent | environment
- Tags: <from the list below>
- Better prompt: <the exact rewrite of the worst prompt, or the exact instruction line that would have prevented the friction>
```

Tags:

| Tag | Looks like |
|-----|------------|
| `vague-goal` | no definition of done; the agent had to guess when to stop |
| `missing-context` | paths, versions, env, earlier decisions the agent had to dig for or guessed wrong |
| `ambiguous-referent` | "it", "that thing", "the usual", "fix the bug" with three bugs in view |
| `kitchen-sink` | several unrelated asks in one prompt, some silently dropped |
| `mid-flight-pivot` | the goal changed after work started |
| `correction-loop` | "no, I meant…" more than once for the same thing |
| `babysitting` | "continue", "go on", "?", "status?" nudges |
| `repeat-yourself` | an instruction typed by hand that belongs in an instruction file |
| `over-steering` | dictating how, step by step, where stating what and why would do |
| `no-proof-asked` | accepted "done" with no test, output or link as evidence |
| `wall-of-rules` | long instructions the agent ignored, or that contradict each other |
| `agent-fault` | good prompt, bad agent: credit to the user |
| `good-prompt` | a prompt worth framing: quote it for the compliment |

Quotes must be verbatim. Never copy secrets, keys, tokens, emails or customer data; write `[redacted]`. Wait for every analyst to finish before step 4.

## 4. Mine the patterns (one subagent)

Brief one fresh subagent with `$R/analysis/`, `$R/insights.json`, `$R/stats.tsv` and `$R/instructions/`. It writes `$R/patterns.md`:

- **Ranked patterns.** Group tags across sessions. Keep a pattern seen in 2 or more sessions, or in one session where it cost a lot. Rank by cost: correction turns, nudges, errors, stalls and hours from `insights.json`. For each: name, session count, 2 or 3 receipts (hash, turn, quote), cost, and the fix. Patterns mostly blamed on the agent go in a separate "Agent crimes" list, not the user's.
- **Instruction-file audit.** Rules present but ignored (receipts from the trajectories), rules missing (every `repeat-yourself` instruction), contradictions, and bloat (word count against how much of it the agents visibly used). Include the prompt template if step 2 found one.
- **Credit.** The best `good-prompt` and `agent-fault` receipts.
- **House rules.** At most 10 lines the user could paste into their instruction file, each one traceable to a pattern above.
- **Headline numbers.** 3 to 5 real numbers, each with its source file and field, for the opening burn.

## 5. Write the roast (one subagent), then fact-check it (another)

Brief a **writer** with `$R/patterns.md`, the heat level and the tone rules below. It writes `$R/roast.md` in this shape:

```markdown
# Roast: <user's> prompting, <window>

> <opening burn built on one or two real numbers, e.g. sessions, nudges, error rate>

## The rap sheet
### 1. <cheeky title for the pattern>
**The burn.** <1 to 3 sentences>
**Exhibit A.** `<hash>` turn <n>: "<quote>"
**What it cost.** <turns, errors, minutes>
**Fix it.** <the rewritten prompt, or the exact line to add, cut or change in the instruction file>

<3 to 7 entries, most expensive first>

## Your instruction files, reviewed
<ignored rules, missing rules, contradictions, bloat; each with its fix>

## Annoyingly, you're good at
<one or two backhanded compliments, with receipts>

## House rules
<fenced block, at most 10 lines, ready to paste>

## Mic drop
<one line>
```

Tone rules for the writer:

- **Roast the habit, never the person.** Nothing about looks, identity, health, family, money, job, or anything personal glimpsed in a session.
- **Specific beats loud.** A joke that would fit anyone's prompts is filler: cut it. The best burns quote the user back to themselves.
- **No receipt, no burn. No fix, no burn.**
- **Tight.** Under about 1,200 words. A roast that drags stops being funny; keep the five best burns over seven good ones.
- **The fix is dead serious** at every heat level: a real rewrite or a real instruction line, never "be more specific" or "add more context" on its own.
- **Heat.** `mild`: affectionate ribbing. `medium`: sassy, a little savage. `extra-crispy`: savage, and swearing is fine if the user asked for it. Heat changes the jokes, not the facts.
- **Blame fairly.** Where the agent fumbled a good prompt, roast the agent for a line and give the user the credit. Bill the user only for costs the analyses blame on the prompt or the instructions. Quote orchestrator-written prompts as "your skill wrote", never as the user's own words, in burns and compliments alike.

Then brief a separate **fact-checker** with `$R/roast.md`, `$R/sessions/`, `$R/insights.json`, `$R/analysis/` and `$R/patterns.md`. It checks that every quote appears verbatim in the named session (search the session file for it), every quote put in the user's mouth was typed by the user, every cost billed to the user is one the analyses blame on the prompt or the instructions, every number matches its source, every burn has a fix that is concrete enough to paste, and nothing personal or secret slipped in. It replies `PASS` or a numbered list of fixes. Send fixes back to the writer and re-check; after two rounds, cut any burn that still fails.

## 6. Deliver

- Show the whole roast in the chat; it is the product. Give the path to `$R/roast.md` after it.
- Offer to apply the house rules to the user's instruction file. Write to it only after they say yes, and show the diff.
- Do not save the roast into the project. The scratch folder holds session excerpts; it stays outside the repo.
