# Custom instructions or custom rules? Setting limits for a ChatGPT dot

A dot has two places for limits, and the names are easy to mix up. **Custom instructions** tell your dot how to work and what matters. **Custom rules** decide what happens when it's about to take a particular action. Your values go in the first. Your hard stops go in both.

## Custom instructions: what your dot stands for

These belong to your dot alone. They're separate from your ChatGPT custom instructions, so anything you wrote there doesn't cover it. OpenAI suggests thinking of them as "an AGENTS.md for how you work."

**In chat, anywhere:** paste your Ground and add, "Save this as an ongoing instruction, word for word. Then show me what you saved."

**On mobile:** open the sidebar, choose **Customize > Behavior**, pick your dot's name, and edit **How [your dot] handles tasks**. If you don't see Behavior, use chat.

## An example to paste

{{GROUND}}

## Custom rules: what stops it

On desktop and web, go to **Settings > Personalization**, then **Custom rules** under **Permissions**. Select **Add**, describe the action, and choose one:

| Choice | Use it for |
|---|---|
| Take action without asking | Small things you'd never want to be asked about |
| Take action when you say so | Things you'll request by name |
| Ask before taking action | Sending, posting, sharing, booking |
| Hand off to you | Things only a person should do, such as deleting shared files |

Go through your "never" lines one at a time. If a line is about an action, give it a rule too. "Never treat 'draft this' as permission to send it" becomes **Ask before taking action** on sending messages. "Accuracy over confidence" can't become a rule. It lives in the instructions.

## How the two work together

Before your dot does something that affects your accounts or shares information, an automatic review checks it against your instructions, your permissions, your custom rules and OpenAI's own safety requirements. So a clearly written line gets read at the moment it counts, not only at the start.

OpenAI is plain about the limit: rules are instructions your dot tries to follow, and it can make mistakes.

## Your dot isn't always the one reading

A dot can hand work to background agents and separate threads. Each new task gets context from your dot, but not every conversation you've had. If a limit matters for a job you're handing over, say it again in the request.

## Sources

- [Control your dot](https://learn.chatgpt.com/docs/dots/controls), OpenAI
- [Personalize your dot](https://developers.openai.com/training/walkthroughs/dots/personalize), OpenAI
- [Tasks and memory](https://learn.chatgpt.com/docs/dots/tasks-and-memory), OpenAI

Next: [write your own Ground](/ground/publish), or see [where rules go in other agents](/guardrails).
