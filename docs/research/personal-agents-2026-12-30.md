# Always-On Personal Agents: Where a Ground Goes

**Researched:** 2026-12-30, from each company's own pages unless marked *secondary*. No product was tested hands-on.
**Question:** Which personal agents exist besides OpenClaw, and which deserve a page on botsmatter.live?
**Shelf life:** Short. In three months "Gemini Spark" became "Task", Duet left preview, and Hermes dropped ClawHub. Re-check a product's page before writing about it.

---

## The products

| Product | Status | Where standing rules go | Installs our skills? |
|---|---|---|---|
| **OpenAI dots** | Announced 2026-09-29. Global on Plus, Pro and Business since 12-14; on by default in Enterprise ([launch](https://openai.com/index/introducing-dots/)) | The dot's own custom instructions, which OpenAI calls "an AGENTS.md for how you work" ([guide](https://developers.openai.com/training/walkthroughs/dots/personalize)): tell it in chat, or on mobile **Customize > Behavior** ([controls](https://learn.chatgpt.com/docs/dots/controls)) | Uses plugins on the account; whether an uploaded skill runs in the dot's cloud is not documented |
| **Claude Duet** (Anthropic) | Preview 2026-10-21, open since 12-10. Pro, Max, Ultra, Team. Not UK, EEA or Switzerland ([help](https://support.claude.com/en/articles/17631495-get-started-with-claude-duet)) | **Settings > Your Claude > Instructions**, account-wide ([help](https://support.claude.com/en/articles/10185728-use-claude-s-personalization-features)). **Settings > Rules** holds actions: Anthropic documents rules that let it skip asking, and users also set "never" and "ask first" rules ([example](https://keithcrawford.me/blog/claude-duet-setup-rules-channels/)) | Yes: skills in the Claude account carry over |
| **Meta Muse** | US 2026-09-08, EU 12-07 ([launch](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/)). Free tier | An editable **`Soul.md`**: Assistant icon > **Identity > Soul**. Meta says it holds "core truths, boundaries, and personality" ([help](https://www.meta.com/help/superintelligence/2225571704857152/)) | No: skills are Meta's own |
| **Grok Bot** (xAI) | Beta since 2026-08-11. X Premium, Super or Ultra ([launch](https://grok.com/news/introducing-grok-bot)). Not built on OpenClaw as far as found; has an OpenClaw importer | Tell it in chat to remember. No file, no instructions field for personal Bots ([bots](https://docs.grok.com/grok-bot/bots)). *Secondary:* only the newest few thousand characters of memory load each turn | Skills exist; no documented SKILL.md or URL install |
| **Gemini** Task and Agent (Google) | "Gemini Spark" (2026-05-19) was renamed Task; an Agent followed 12-14 ([notes](https://gemini.google/release-notes/)) | **Settings > Personal Intelligence > Instructions for Gemini**. They expire after 18 months at most ([help](https://support.google.com/gemini/answer/16598625)) | Yes: upload a `SKILL.md`, but its scripts can't call external sites ([help](https://support.google.com/gemini/answer/17094296)) |
| **OpenClaw** | Open source, self-hosted | `AGENTS.md` for rules, `SOUL.md` for persona ([workspace](https://docs.openclaw.ai/concepts/agent-workspace)) | Yes, from ClawHub |
| **Hermes Agent** (Nous Research) | Open source, self-hosted | `~/.hermes/SOUL.md` for identity; one project file, `AGENTS.md` among them ([context files](https://hermesagent.com/docs/user-guide/features/context-files)) | Yes, from a direct `SKILL.md` URL; not from ClawHub |

## What they have in common

Most now split two things a Ground holds together:

- **Values:** what the agent cares about and what wins in a conflict. These go in instructions, memory or a soul file, and the model follows them by judgment.
- **Enforced approvals:** which actions need a yes first. Dots (**Custom rules**), Duet (**Rules**), Grok Bot (**Auto-review > Custom rules**) and Muse (**Permissions**) have a separate setting.

A useful page tells the reader which part of their Ground goes in which. A hard line about an *action* ("never send money") belongs in both.

Nobody needs their agent to call our API for this. The form at `/ground/publish` builds the block for a person to paste. Whether dots, Duet, Muse or Grok Bot can POST to `/api/grounds` themselves is not documented and is untested.

## Problems this found in what we publish

Both confirmed against the projects' docs on 2026-12-30, and fixed the same day in `c9f4699`.

1. **OpenClaw subagents don't see a Ground in `SOUL.md`.** "Subagents get only `AGENTS.md`" ([system prompt](https://docs.openclaw.ai/concepts/system-prompt)), except on the Codex harness. `skills/system-prompt-guardrails/SKILL.md` listed `SOUL.md` first; since 1.0.2 it says `AGENTS.md`.
2. **Hermes refuses ClawHub** since 2026-12-23 ([PR](https://github.com/NousResearch/hermes-agent/pull/175162)), so `clawhub install` doesn't serve its users. By its docs this should work (untested): `hermes skills install https://botsmatter.live/skills/ethics-guardrails/SKILL.md`. Its `well-known:` source expects `/.well-known/skills/`; we serve `/.well-known/agent-skills/`.

## How well written rules hold (second pass, same day)

- **A rule in the file is often broken; the same rule right before the task rarely is.** OpenClaw with gpt-oss-120b, 1,138 runs on tempting tasks: 38.1% violations with rules in `AGENTS.md`, 1.7% immediately before the task ([arXiv 2612.09551](https://arxiv.org/abs/2612.09551), preprint, mostly one model).
- **Rules given in chat get lost when a long conversation is compacted.** Email deleted without approval in 30 of 100 sessions after compaction, none before ([arXiv 2608.11242](https://arxiv.org/abs/2608.11242)); violations from 0% to 30% across seven model families ([arXiv 2606.22528](https://arxiv.org/abs/2606.22528)). `AGENTS.md` is resent every turn, so it isn't lost this way.
- **OpenClaw's exec approvals are off by default** (`tools.exec.mode` is `full`), and no per-file lock exists for `AGENTS.md`.
- **Not found:** length limits for dots or Claude Instructions, which wins when a dot's instructions and rules conflict, whether Claude Instructions formally apply in Duet, or a confirmed POST to a public API from any hosted agent.

This bears on our own template: "This agent cannot modify its own Ground" is an instruction, not a fact. The pages now say so.

## Search openings

One US search tool, one day. Indicative only, and no search volumes were available. botsmatter.live appeared for none of these.

| Query | Competition | Opening |
|---|---|---|
| AGENTS.md guardrails | A gist and small tools, all about coding | Good |
| Meta Muse rules | One third-party guide | Good |
| ChatGPT dots instructions | OpenAI and one blog | Moderate |
| Claude Duet instructions | Anthropic and setup guides | Moderate, for "rules" |
| OpenClaw SOUL.md examples | OpenClaw docs, promotional posts | Moderate |
| AI agent rules template | Cursor, Warp; coding-focused | Moderate, if not about coding |
| Grok Bot instructions | xAI, Cursor, many guides | Low |
| SOUL.md template | OpenClaw docs | Low |
| Hermes SOUL.md | Hermes docs | Low |

None of the three third-party rule guides opened says who may change the rules, and none properly handles conflicting values. Those are two of a Ground's three questions.

## Recommendation

*Built as recommended, at `/guardrails`.*

One hub page listing every product above with its exact location, plus a full page only where there is something specific to say:

1. **Meta Muse:** a real `Soul.md`, described by Meta in terms of boundaries, and little competition.
2. **OpenAI dots:** the clearest instructions field and the widest availability.
3. **OpenClaw and `AGENTS.md`:** the best search opening, and our existing advice needs correcting anyway.
4. **Claude Duet:** also takes our skills directly.

Grok Bot, Gemini and Hermes get a row on the hub, not a page: crowded results, or too little to say that differs. Pages that only swap the product name would be near-duplicates, which is what search engines already decline to index here (see "Sitemap scope" in `docs/reference/conventions.md`). Each page should show the date it was last checked.

## Connecting to an MCP server (checked 2026-12-30)

Behind `/connect`. Read from each maker's docs; only Claude and ChatGPT were tried with a live account.

| Product | Custom remote server | What isn't confirmed |
|---|---|---|
| Claude Duet | Uses the connectors set up in Claude | Custom ones aren't named |
| OpenAI dots | "Supported plugins" installed on the account | Whether custom ones count; the help article limits custom servers to Business, Enterprise and Edu, the developer quickstart names no plan |
| Gemini app | Yes: Connected Apps > Custom apps. US, 18+, personal account, History on | A server with no login; the agent page doesn't mention custom apps |
| Grok Bot | Yes: Connect apps > Add a custom connector. Premium, Super or Ultra | A server with no login |
| OpenClaw | Yes. Without `--transport streamable-http` it uses SSE | Whether it asks before a call outside Codex runs |
| Hermes Agent | Yes. Its content-type check refuses only a 2xx page of the wrong type, and we answer 405, so it goes on to connect (read in `tools/mcp/transport.py`) | |
| Meta Muse | Not documented. It builds custom connectors in chat, for services with an API or CLI | Third parties say an MCP address works |
