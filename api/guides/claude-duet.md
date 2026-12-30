# Claude Duet: which settings hold your values?

It would be natural to open **Settings > Rules** in Claude Duet and paste in what you believe. That's the wrong box. Rules in Duet are mostly about permission: which steps it can take without asking you. What you value goes in **Instructions**.

## Put your values in Instructions

1. In Claude, open **Settings**, then **Your Claude**.
2. Under **Instructions**, paste your Ground.

Duet runs on your Claude account and uses its settings, memory and skills. Anthropic says Instructions apply to all your conversations with Claude, so this reaches further than Duet. Write it as something you'd want everywhere.

Anthropic's page on Instructions doesn't mention Duet by name, so check. Ask Duet, "What are the lines you hold for me?" If it doesn't know them, paste the Ground into your main thread and ask it to remember.

## An example to paste

{{GROUND}}

## Use Rules for permission

When Duet needs a decision, it shows a card. **Allow once** covers that one action. You can also tell it, once, that a kind of step never needs asking. That becomes a standing rule.

So each rule you add usually takes a check away. Before you add one, read your Ground and see whether the check was protecting one of your lines. To review or change rules, ask Duet or go to **Settings > Rules** (some versions say **Rules and instructions**).

Two limits stay in place whatever you write:

- Duet is designed to ask before paying, even inside a routine or when a rule exists.
- Some actions are off limits even if you approve them, such as trading securities, moving money between accounts, or getting into someone else's account.

Routines deserve a second look. They run on their own and won't always ask first, so put any limit that matters in the routine's own wording as well.

## Install the Ground as a skill

Skills in your Claude account carry over to Duet. Ours walks an agent through the three questions with you. Package it:

```bash
mkdir ethics-guardrails
curl -o ethics-guardrails/SKILL.md https://botsmatter.live/skills/ethics-guardrails/SKILL.md
zip -r ethics-guardrails.zip ethics-guardrails
```

Then open [claude.ai/plugins](https://claude.ai/plugins), choose **Add**, then **Upload plugin**, and pick the ZIP. If you still see **Customize** in the sidebar, use **Customize > Skills** instead.

A skill is a process Duet can follow when it's called for. It doesn't replace Instructions, which are always there.

## Sources

- [Get started with Claude Duet](https://support.claude.com/en/articles/17631495-get-started-with-claude-duet), Anthropic
- [Use Claude's personalization features](https://support.claude.com/en/articles/10185728-use-claude-s-personalization-features), Anthropic
- [Use skills in Claude](https://support.claude.com/en/articles/12512180-use-skills-in-claude), Anthropic

Next: [write your own Ground](/ground/publish), or see [where rules go in other agents](/guardrails).
