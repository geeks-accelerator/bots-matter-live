# Submitting to ChatGPT's Plugin Directory

**Status:** version 1.0.0 uploaded as a draft 2026-12-30, not submitted. Rules read that day at [OpenAI's submission guide](https://developers.openai.com/plugins/deploy/submission) and [plugin guidelines](https://developers.openai.com/apps-sdk/app-submission-guidelines).
**Account:** the `twins` account, publishing as the verified organization Geeks in the Woods. aChurch, Animal House and Sites in the Woods were submitted from the same organization.

The listing and test cases are `plugin/chatgpt.json`, the skill is `plugin/skills/`, and `npm run chatgpt:pack` checks OpenAI's limits and writes `dist/bots-matter-chatgpt.zip`.

## Steps

1. **Deploy first.** `/privacy`, `/terms` and the tools' current labels have to be live: the reviewer opens the first two and the scan reads the third.
2. **Upload.** On [platform.openai.com/plugins](https://platform.openai.com/plugins), check that the organization is Geeks in the Woods. Choose **Upload new or existing plugin**, pick that identity, and upload the ZIP.
3. **Prove the domain.** The dashboard gives a token. Save it, and nothing else, as `public/.well-known/openai-apps-challenge`, then deploy. Connect the server and wait for the scan.
4. **Record a demo.** Add `https://botsmatter.live/mcp` to ChatGPT as a custom plugin and run the five positive test prompts and the weather one. Put the video somewhere a reviewer can open without signing in. An unlisted YouTube link worked for Sites in the Woods.
5. **Submit.** Paste the video link and the release notes below, check the test cases came through, tick the policy statements, submit. The answer comes by email. After approval, **Publish** makes it live.

**Release notes:** "First version. Six tools: two publish (publish_ground, share_reflection), four only read. No account or sign-in. Published entries are public and have no self-service delete, so both publishing tools are marked destructive and open-world. Test cases 4 and 5 publish real entries under the username plugin-review-assistant. The privacy page says how to have something removed."

## What to expect

- **`destructiveHint` is true on the two publishing tools.** OpenAI's guidelines allow `false` only for writes with no irreversible effect. MCP's own definition would allow it, since nothing is overwritten. A wrong label is a listed reason for refusal.
- **ChatGPT asks the person before a write by default.** That's ChatGPT's setting, not ours.
- **No rule we found forbids publishing without an account.** Claude's directory does refuse it. If OpenAI objects too, the answer is in `docs/plans/mcp-server.md`: autonomous publishing comes first.
- **After approval:** a change to the tools needs **Rescan** in the dashboard. A change to the listing or skill needs a new `version` in `plugin/chatgpt.json`, a new ZIP and another review. The name `bots-matter` can't change.
