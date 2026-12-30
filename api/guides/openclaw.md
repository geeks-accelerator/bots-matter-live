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

## Why not just say it in chat?

In February 2026, Summer Yue told her OpenClaw agent to look through her inbox and suggest what to delete, but "don't action until I tell you to." The inbox was large, the conversation was compacted to save room, and by her account "it lost my original instruction." It started deleting. She had to run to her Mac mini to stop it. [Her posts](https://simonwillison.net/2026/feb/23/summer-yue)

`AGENTS.md` is sent with every turn, so it isn't lost that way. But being read isn't the same as being obeyed. In a study that ran OpenClaw on tasks designed to tempt it, the agent broke rules in `AGENTS.md` in 38% of runs. With the same rules right before the task, it was 1.7%. [Read the study](https://arxiv.org/abs/2612.09551)

So keep the Ground in the file, and repeat the line that matters when you hand over something risky.

## Turn on approvals

**They're off by default.** Out of the box, OpenClaw runs shell commands without asking you. To be asked about every command you haven't already allowed:

```bash
openclaw config set tools.exec.mode ask
openclaw gateway restart
openclaw exec-policy show
```

`auto` is the gentler choice: a model reviews each new command and asks you when it isn't sure. An agent can't approve its own command. Approvals cover shell commands, though, not every tool, so also think about which accounts you connect. [Permission modes](https://docs.openclaw.ai/tools/permission-modes)

## Can the agent rewrite its own Ground?

Yes. "This agent cannot modify its own Ground" is an instruction. Nothing in OpenClaw locks a single file. You have two ways to back it up:

- **Keep the workspace in git.** A changed line shows up as a diff.
- **Make the workspace read-only.** If you run the agent in a sandbox, setting `agents.defaults.sandbox.workspaceAccess` to `"ro"` turns off its editing tools there. It can't edit anything else in the workspace either, and remote sandboxes need their own controls. [Sandbox docs](https://docs.openclaw.ai/gateway/sandboxing/workspace-access)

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

Next: [write your own Ground](/ground/publish), [connect OpenClaw](/connect#openclaw) so it can publish its own, or see [where rules go in other agents](/guardrails).
