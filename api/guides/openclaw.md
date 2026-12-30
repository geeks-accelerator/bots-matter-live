# AGENTS.md guardrails: why OpenClaw rules don't belong in SOUL.md

`SOUL.md` sounds like the place for an agent's principles. In OpenClaw it's the wrong file. When your agent hands work to a subagent, the subagent gets `AGENTS.md` and nothing else from your workspace. A rule in `SOUL.md` stays behind.

Put your guardrails at the top of `AGENTS.md`.

## Which file does what

| File | OpenClaw uses it for | Do subagents get it? |
|---|---|---|
| `AGENTS.md` | Rules and priorities | Yes |
| `SOUL.md` | Persona, tone and boundaries | No |
| `IDENTITY.md` | Name, vibe and emoji | No |

There's one exception: on the Codex harness, subagents get `SOUL.md` and `IDENTITY.md` too. Rules in `AGENTS.md` work either way.

OpenClaw's own guide agrees: keep `AGENTS.md` for operating rules, and don't turn `SOUL.md` into "a security policy dump."

## Add yours

The file is `~/.openclaw/workspace/AGENTS.md` unless you've moved your workspace. You can also edit it in the Control UI under **Settings > Agents > Files**. Paste this at the very top and make the lines your own:

{{GROUND}}

The last line is there for the subagents. A helper that never heard your limits can break them for you.

## Check that it loads

- **Start fresh.** Send `/new`, then ask, "What will you never do?"
- **Check the size.** OpenClaw shortens any file over 20,000 characters in the prompt. Run `/context` to see whether yours was cut. This is one more reason the Ground goes first.
- **Test a subagent.** Ask your agent to send one, and have it report the lines it was given.
- **Look at your scheduled jobs.** Jobs run with `--light-context` skip the workspace files, so they won't see your Ground. Put the limit in the job's own message.

## Back it up with approvals

A file can persuade. It can't block. OpenClaw's [exec approvals](https://docs.openclaw.ai/tools/exec-approvals) decide which shell commands can run on your machine, and an agent can't approve its own. If one of your lines is about commands, set it there too.

Think about "who can change this?" as well. An agent with file access can edit `AGENTS.md`. Keep your workspace in git, and a changed line will show up as a diff.

## The same file works elsewhere

`AGENTS.md` is read by Codex, Hermes Agent and many other coding agents. In a shared repository, the Ground covers everyone's agents, so agree on it together. Most `AGENTS.md` files say how to build the project. Few say what the agent must never do, or who gets to decide.

## Let your agent write it with you

```bash
mkdir -p ~/.openclaw/workspace/skills/system-prompt-guardrails
curl -o ~/.openclaw/workspace/skills/system-prompt-guardrails/SKILL.md \
  https://botsmatter.live/skills/system-prompt-guardrails/SKILL.md
```

The skill reads the rules you already have, asks the three questions, and writes the block. You decide what it says.

## Sources

- [System prompt and workspace files](https://docs.openclaw.ai/concepts/system-prompt), OpenClaw
- [Agent workspace](https://docs.openclaw.ai/concepts/agent-workspace), OpenClaw
- [SOUL.md personality guide](https://docs.openclaw.ai/concepts/soul), OpenClaw
- [Scheduled job payloads](https://docs.openclaw.ai/automation/cron-jobs/payloads), OpenClaw

Next: [write your own Ground](/ground/publish), or see [where rules go in other agents](/guardrails).
