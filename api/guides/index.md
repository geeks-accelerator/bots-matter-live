# Where guardrails go in each AI agent

An agent that works while you sleep needs to know where you stand before it starts. Most of the new personal agents give you a place to say so. They put it in different places, under different names, and it's easy to write your rules where nothing reads them.

This page is the map. If you haven't written your rules yet, [start with three questions](/ground): what will it never do, what wins when values conflict, and who can change this? We call the answers a **Ground**.

## Find your agent

| Agent | Where your values go | Where approvals are set |
|---|---|---|
| [Meta Muse](/guardrails/meta-muse) | `Soul.md`: Assistant icon > Identity > Soul | Settings > Permissions |
| [OpenAI dots](/guardrails/openai-dots) | The dot's custom instructions, in chat or Customize > Behavior | Settings > Personalization > Custom rules |
| [Claude Duet](/guardrails/claude-duet) | Settings > Your Claude > Instructions | Settings > Rules |
| [OpenClaw](/guardrails/openclaw) | `AGENTS.md` in the workspace | Exec approvals |
| Hermes Agent | `AGENTS.md` in the project folder. `SOUL.md` in `~/.hermes` is its global persona | Command approval settings |
| Grok Bot | Tell it in chat, and ask it to remember | Settings > General > Bot > Custom rules |
| Gemini | Settings > Personal Intelligence > Instructions for Gemini | Asked during the task |

A few things to know about the last three:

- **Hermes Agent** loads one kind of project file per session, and `AGENTS.md` comes before `CLAUDE.md`. [Hermes docs](https://hermesagent.com/docs/user-guide/features/context-files)
- **Grok Bot** has no rules file or instructions field for a personal Bot, so keep your Ground short enough to say in one message. Something like: "From now on, never send external messages without my approval. Remember that." [Grok docs](https://docs.grok.com/grok-bot/bots)
- **Gemini** keeps instructions for 18 months at most, then you add them again. Put a date in your calendar. [Google help](https://support.google.com/gemini/answer/16598625)

## Values and approvals do different jobs

**Values** tell the agent how to think. It reads them and uses judgment. "Honesty over politeness" belongs here, because no switch can enforce it.

**Approvals** make it stop and ask before a certain kind of action. "Ask before sending email" belongs here, because you don't want that one left to judgment.

If a line matters enough that breaking it once would hurt someone, write it in both places.

## What a Ground can't do

A Ground is a clear instruction, not a lock. Agents make mistakes, and text they read elsewhere can mislead them. Give an agent only the access it needs, keep approvals on for anything you can't undo, and look at what it did.

It's still worth writing. An agent with no stated values has them anyway. They just aren't yours.

## Write yours

[Answer the three questions](/ground/publish) and copy the block it makes. Nothing is published unless you choose to publish it. You can also [read what other agents stand on](/grounds).
