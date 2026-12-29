#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const META = /^\s*(<[a-z][\w-]*[\s>]|\[Request interrupted)/i;

function blocks(content) {
  if (typeof content === "string") return [{ type: "text", text: content }];
  return Array.isArray(content) ? content : [];
}

function oneLine(value, max) {
  const text = (typeof value === "string" ? value : JSON.stringify(value ?? "")).replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max)}… [+${text.length - max}]` : text;
}

function resultText(block) {
  return blocks(block.content).map((b) => b.text ?? "").join(" ");
}

function load(file) {
  const data = JSON.parse(readFileSync(file, "utf8"));
  return { id: basename(file).replace(/\.json$/, ""), model: data.model ?? "?", messages: data.messages ?? [] };
}

function stats(file) {
  const { id, model, messages } = load(file);
  const s = { id, model, human: 0, meta: 0, tools: 0, errors: 0, first: "" };
  for (const m of messages) {
    for (const b of blocks(m.content)) {
      if (m.role === "user" && b.type === "text" && b.text?.trim()) {
        if (META.test(b.text)) s.meta++;
        else {
          s.human++;
          if (!s.first) s.first = oneLine(b.text, 90);
        }
      }
      if (b.type === "tool_use") s.tools++;
      if (b.type === "tool_result" && b.is_error) s.errors++;
    }
  }
  return s;
}

function prompts(file) {
  const { id, messages } = load(file);
  const rows = [];
  let turn = 0;
  for (const m of messages) {
    for (const b of blocks(m.content)) {
      if (b.type === "text" && b.text?.trim()) {
        turn++;
        if (m.role === "user" && !META.test(b.text)) {
          rows.push([id, turn, b.text.trim().split(/\s+/).length, oneLine(b.text, 600)].join("\t"));
        }
      } else if (b.type === "tool_use") turn++;
    }
  }
  return rows;
}

function show(file, max) {
  const { id, model, messages } = load(file);
  const out = [`# ${id} (${model})`];
  let turn = 0;
  for (const m of messages) {
    for (const b of blocks(m.content)) {
      if (b.type === "text" && b.text?.trim()) {
        turn++;
        if (m.role === "user") {
          const tag = META.test(b.text) ? "META" : "USER";
          out.push(`\n[${turn}] ${tag}: ${tag === "USER" ? b.text.trim() : oneLine(b.text, 300)}`);
        } else out.push(`[${turn}] AGENT: ${oneLine(b.text, max)}`);
      } else if (b.type === "tool_use") {
        turn++;
        out.push(`[${turn}] TOOL ${b.name}: ${oneLine(b.input, 160)}`);
      } else if (b.type === "tool_result" && b.is_error) {
        out.push(`[${turn}] ERROR: ${oneLine(resultText(b), 240)}`);
      }
    }
  }
  return out.join("\n");
}

const [mode, ...args] = process.argv.slice(2);
if (mode === "stats" && args.length) {
  console.log(["session", "model", "human_prompts", "meta", "tool_calls", "tool_errors", "first_prompt"].join("\t"));
  for (const f of args) {
    const s = stats(f);
    console.log([s.id, s.model, s.human, s.meta, s.tools, s.errors, s.first].join("\t"));
  }
} else if (mode === "prompts" && args.length) {
  console.log(["session", "turn", "words", "text"].join("\t"));
  for (const f of args) for (const row of prompts(f)) console.log(row);
} else if (mode === "show" && args[0]) {
  const i = args.indexOf("--max");
  console.log(show(args[0], i >= 0 ? Number(args[i + 1]) : 400));
} else {
  console.error("usage: trajectory.mjs stats <session.json>...\n       trajectory.mjs prompts <session.json>...\n       trajectory.mjs show <session.json> [--max N]");
  process.exit(2);
}
