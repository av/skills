<img src="../assets/logos/roast-me.svg" width="72" align="left" hspace="12" alt="">

# roast-me

Roast the user's prompting and agent instructions with receipts from their own past coding-agent sessions, then hand back fixes they can paste. Installs TraceQuest (viktor-com/tracequest), pulls the user's prompts out of those sessions (Claude Code, Codex, Cursor, OpenCode, Grok, Droid and more), has subagents analyse each trajectory (what was asked, what the agent did, where it went sideways and why), mines the evidence into recurring patterns, and delivers specific, receipt-backed advice on prompts and instruction files (AGENTS.md, CLAUDE.md, rules) as a cheeky, sassy roast. Works in any harness. Use when the user says "roast me", "roast my prompts", "how bad is my prompting", "critique how I talk to agents", or wants honest feedback on their agent instructions.

```bash
npx skills add av/skills --skill roast-me
```

Part of [av/skills](https://github.com/av/skills) — a library of agent skills for Claude Code, Codex, OpenCode and other coding agents.
