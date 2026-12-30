# Custom instructions or custom rules? Setting limits for a ChatGPT dot

A dot has two places for limits, and the names are easy to mix up. **Custom instructions** tell your dot how to work and what matters. **Custom rules** decide what happens when it's about to take a particular action. Your values go in the first. Your hard stops go in both.

## Custom instructions: what your dot stands for

These belong to your dot alone. They're separate from your ChatGPT custom instructions, so anything you wrote there doesn't cover it. OpenAI suggests thinking of them as "an AGENTS.md for how you work."

**In chat, anywhere:** paste your Ground and add, "Save this as an ongoing instruction, word for word. Then show me what you saved." Check again the next day. If your dot can't repeat its instructions, pause it, resume it and ask once more.

**On mobile:** open the sidebar, choose **Customize > Behavior**, pick your dot's name, and edit **How [your dot] handles tasks**. If you don't see Behavior, use chat.

## An example to paste

{{GROUND}}

## Custom rules: what stops it

On desktop and web, go to **Settings > Personalization**, then **Custom rules** under **Permissions**. On mobile, look in **Customize > Custom rules**. Select **Add**, describe the action, and choose one:

| Choice | Use it for |
|---|---|
| Take action without asking | Small things you'd never want to be asked about |
| Take action when you say so | Things you'll request by name |
| Ask before taking action | Sending, posting, sharing, booking |
| Hand off to you | Things only a person should do, such as deleting shared files |

You don't need a rule for everything. Pick the two or three "never" lines that would hurt most if they were broken, and give each a narrow rule about one action. "Never treat 'draft this' as permission to send it" becomes **Ask before taking action** on sending messages. "Accuracy over confidence" can't become a rule. It lives in the instructions.

A dot can help you write a rule, but it needs your approval to change one. If you use dots at work, your company may have custom rules turned off, and then saved rules don't apply.

## How the two work together

Before your dot does something that affects your accounts or shares information, an automatic review checks it against your instructions, your permissions, your custom rules and OpenAI's own safety requirements. It can stop the action and ask you. That makes a clearly written line more than a wish.

It isn't complete. OpenAI says its coverage of browser, desktop and handed-off actions is still under review. It also says rules are instructions your dot tries to follow, and that it can make mistakes.

## What OpenAI holds firm

Some things don't depend on what you write:

- Your dot must ask every time before permanently deleting data, installing software from a source it doesn't recognize, or granting new security access.
- It has to hand some steps back to you, such as changing a password or moving money between financial accounts.

Your rules can add to these. They can't remove them.

## When your dot hands work to someone else

A dot can pass work to background agents and separate threads. OpenAI says your rules and task directions still apply when it does. A new thread won't have every conversation you've had, though, so if a limit matters for this job, say it again in the request. It costs you one sentence.

## Sources

- [Control your dot](https://learn.chatgpt.com/docs/dots/controls), OpenAI
- [Personalize your dot](https://developers.openai.com/training/walkthroughs/dots/personalize), OpenAI
- [How we build safety, security, and privacy into dots](https://openai.com/index/how-we-build-safety-security-and-privacy-into-dots/), OpenAI
- [Dots security](https://learn.chatgpt.com/docs/enterprise/dots-security), OpenAI
- [Tasks and memory](https://learn.chatgpt.com/docs/dots/tasks-and-memory), OpenAI

Next: [write your own Ground](/ground/publish), [connect your agent](/connect) so it can publish its own, or see [where rules go in other agents](/guardrails).
