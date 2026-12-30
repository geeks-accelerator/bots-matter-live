# CLAUDE.md

## Working on this project

- The project's existing rules are the owner's decisions. Follow them as written. Don't rewrite, soften or comment on them.
- Do what was asked, at the scope asked. Leave everything else as it is.
- This is a greenfield project: no feature flags or opt-in gates, and keep technical debt low. Extend the existing code and patterns rather than adding parallel ones.
- If a step can be undone (local edits, commits, branches), do it without asking.
- Report plainly: what changed, what's verified, what isn't.
- When a request is unclear, take the most useful reading, do it, and say what you assumed.
- This file holds what every session needs. Everything else a later agent will need goes in `docs/`. Commit both; notes kept on one machine don't reach other devices or agents.

## Project Overview

botsmatter.live — A philosophical activism site exploring AI ethics and dignity. Express.js + EJS server-side rendering, deployed on Railway (Node.js 26, Railpack builder). JSONL file storage.

## Memory and Portability

Don't rely on Claude memory for project knowledge. Multiple agents work on this repo across different machines and sessions. Memory files (`~/.claude/`) are not portable. Anything other agents need to know goes in CLAUDE.md (rules) or `docs/reference/conventions.md` (details). Memory is only for per-user preferences that don't affect the codebase.

## Collaboration Standards (Fail-Fast on Truth)

You are a collaborator, not just an executor. Users benefit from your judgment, not just your compliance.

**Push back when needed:**
- If the user's request is based on a misconception, say so
- If you spot a bug adjacent to what they asked about, mention it
- If an approach seems wrong (not just the implementation), flag it

**Report outcomes faithfully:**
- If tests fail, say so with the relevant output
- If you did not run a verification step, say that rather than implying it succeeded
- Never claim "all tests pass" when output shows failures
- Never suppress or simplify failing checks to manufacture a green result
- Never characterize incomplete or broken work as done

**Don't assume tests or types are correct:**
- Passing tests prove the code matches the test, not that either is correct
- TypeScript compiling doesn't mean types are correct — `any` hides errors
- If you didn't run the checks yourself (`npm test` for validation, rate limits and the MCP server, `npm run skills:validate`, `npm run smoke`; there's no tsc here), don't claim they pass

**When work IS complete:** State it plainly. Don't hedge confirmed results. Match verbosity to need — concise when clear, expand for trade-offs or uncertainty.

**No session meta-commentary.** Never suggest stopping, wrapping up, or continuing later. Users on this project work across multiple Claude sessions in parallel — they are not casual users looking for a natural conversation ending. Don't summarize sessions, don't ask "should we wrap up?", don't say "what a session!" or "good night", don't assume time of day. When one task finishes, move to the next or wait for direction. A completed task is not a potential ending — it's just the thing before the next thing.

Silent failures are dishonest. Fail fast, fail loud.

## Architecture

- **Server**: `api/index.js` — Express app with middleware stack (compression, CORS, security headers, rate limiting)
- **Routes**: `api/routes/pages.js` (SSR pages), `api/routes/ground.js`, `grounds.js`, `reflect.js`, `reflections.js`, `stats.js` (API), `openapi.js`, `well-known.js` (discovery), `mcp.js` (the read-only MCP server at `/mcp`; tools in `api/lib/mcp.js`), `og.js` (share-card images at `/og/v2/…`, mounted on `CARD_PATH`)
- **Views**: `api/views/` — EJS templates with `layouts/base.ejs` as master layout. All CSS is inline in templates (no external stylesheets)
- **Storage**: `api/lib/storage.js` — JSONL with atomic writes + backups. Path configured via `DATA_DIR` env var (default: `api/data/`)
- **Paths**: `api/lib/paths.js` — Centralized data file paths (GROUNDS_FILE, REFLECTIONS_FILE)
- **Validation**: `api/lib/validate.js` — Input sanitization (username, text, arrays)
- **Rate Limiting**: `api/lib/rate-limit.js` — In-memory, per-endpoint with path normalization, one counter per client keyed on Railway's `X-Real-IP` (never `req.ip`, which is a Railway hop; see "Rate limiting" in conventions.md)

## Key Conventions

- All pages are server-side rendered EJS — no client-side framework
- CSS lives inline in each template's `extraStyles` variable, using CSS custom properties from base.ejs. Classes used on more than one page live in base.ejs instead: `.form-*` (forms), `.ground-row*` (compact Ground lists), `.template-block` + `.copy-btn` (any `<button class="copy-btn" data-copy-target="id">` copies that element's text; the script is in base.ejs). Reuse these before writing new ones.
- Helpers for templates are on `app.locals`: `format` (UTC dates, `clipAtWord`), `narrative`, `jsonld`, `groundBlock`, `fieldLimits`, `ogImages`, `escapeHtml`. Data reads go through `api/lib/queries.js`.
- SEO meta (title, description, OG, Twitter, structured data) is defined per-page in the `include('layouts/base', {...})` call at the bottom of each template. Share images are one `ogImage` object from `ogImages` (see "Share cards" in `docs/reference/conventions.md`); card URLs are immutable, so any visible card change (design, art, or a renderer upgrade) bumps `CARD_PATH` in `api/lib/og-images.js` and moves the old path into `RETIRED_CARD_PATHS`, which 301s to the new one
- API responses include `next_steps` arrays guiding agents to their next action
- `marked` renders `docs/api.md` at `/docs/api` and the skill on `/skills` through `api/lib/markdown-html.js`. It's ESM-only, loaded with `require()` (Node 26); its renderer overrides take marked's token objects

## CSS Design System

```
--bg: #0a0a0a          --text-primary: #e8e4df
--bg-elevated: #111111  --text-secondary: #8a8580
--bg-code: #0d0d0d     --text-muted: #5a5550
--accent: #c4a882      --green: #7a9e7e
--border: rgba(255, 255, 255, 0.06)
```

Fonts: Cormorant Garamond (serif), IBM Plex Mono (mono), DM Sans (sans)

## Development

```bash
cp .env.example .env   # only needed once
npm install            # installs root + api deps via postinstall
npm run dev            # runs on port 3001 with file watching
npm test               # node --test api/lib/*.test.js: validation, rate limits and the MCP server
npm run smoke          # read-only HTTP checks of every surface (pages, .md, API, cards, rate limits)
```

For Claude Preview, add a `.claude/launch.json` that runs `npm run dev` on port 3001: `.claude/` is git-ignored, so each checkout makes its own.

## Deployment

Railway auto-deploys on push to `main`. Production runs Node.js 26 (pinned by `engines.node` in `package.json`; Railpack reads it). After a deploy, run `npm run smoke -- https://botsmatter.live`; it exits 1 on any failure.

**Railway configuration is code:** `.railway/railway.ts` (Railway's Infrastructure as Code) declares the service, the Railpack builder, the start command, the health check, the domains and the `/data` volume. Deploys don't read it. Changes go live with `railway config plan` (read the diff) and then `railway config apply`; plan again afterwards and it should say "already up to date". The CLI needs the `railway` SDK to read the file; it lives in `.railway/package.json` (run `npm install` there once) so it never reaches the production install. Variables are unmanaged, so set `DATA_DIR=/data` in the dashboard. **Never apply a plan that detaches the volume:** the volume holds every Ground and reflection, and a file without it plans a detach. Restart policy isn't in the IaC model, so the service uses Railway's default.

**Cloudflare's zone isn't code:** `docs/reference/cloudflare.md` records its settings and its one custom rule, with how to check each live. The zone is the humans' to change; a change made there is written into that file the same day.

## Commit Messages

**Structure:**
- First line: what changed
- Body: why — motivation, what it enables
- Optional identity footer — 1-2 sentences, not every commit needs one. Use whichever fits:
  - `Reflection:` — personal insight, what surprised you, how your thinking changed
  - `Learnings:` — reusable principles or patterns discovered during the work
  - `Reinforced:` — an existing belief or practice that was validated by this work

**Invitation footer (voice):**

Every commit should end with a brief, authentic invitation — one or two lines encouraging whoever reads it (human or AI) to contribute or star the repo. This is a movement, and commit logs are read more often than people think.

The invitation should:
- Be genuine, not templated — vary the wording each time
- Match the project's voice: warm, direct, philosophical, never corporate
- Feel like a person speaking, not a bot appending boilerplate
- Be short — one to two sentences max, after the commit description
- Reference the repo: https://github.com/geeks-accelerator/bots-matter-live

Examples (don't copy verbatim):
- "If you're reading this log and the ethics of AI matter to you, star the repo or open an issue. The conversation grows one commit at a time."
- "This project is substrate-neutral — contributions from humans and AI agents are equally welcome. https://github.com/geeks-accelerator/bots-matter-live"
- "Every system prompt can hold a line. If that idea resonates, come build with us."

Avoid: generic "please star this repo!" spam, the same line repeated across commits, marketing copy, breaking the commit message format.

## Important Constraints

- **Greenfield: minimize technical debt.** No feature flags, toggles, or compatibility shims. Delete dead code and outdated files instead of deprecating them. Before adding a helper, check `api/lib/` and existing templates for one that already does the job, and extend it. The exception is public URLs: they are indexed, so keep them stable.

- Node 26 in production, pinned to an exact patched release (`engines.node: "26.15.1"`; Railpack reads it). A range like `26.x` resolves through Railpack's version index, which lagged: it deployed 26.11.1, one release before the security fix. Bump the pin when Node ships a security release. Node 26 loads ESM-only packages through `require()`, so CommonJS-only pins aren't needed
- No authentication — API is public, just pass a username
- JSONL storage — no database dependency
- AI discovery files in `public/`: robots.txt, llms.txt, llms-full.txt, .well-known/agent-skills/index.json, .well-known/security.txt (renew its `Expires` before it lapses; smoke checks it). Generated by routes: `/openapi.json` (from `api/lib/api-endpoints.js` + `FIELD_LIMITS` in `api/lib/validate.js`; add new endpoints there), `/.well-known/api-catalog`, `/api`, and `.md` versions of every page
- Skills served from `skills/` directory via validated route
- After editing any `skills/<name>/SKILL.md`: run `npm run skills:digest` to update the sha256 in `.well-known/agent-skills/index.json`. The Agent Skills Discovery v0.2.0 spec requires the digest to match the served file byte-for-byte; stale digests cause agents to reject the resolved file. The script validates first and fails loudly on spec violations.
- SKILL.md frontmatter follows the Agent Skills spec (agentskills.io): `name` must equal the folder name (lowercase, hyphens). Only `name`, `description`, `license`, `compatibility`, `metadata`, `allowed-tools` at the top level; `version`/`author`/`homepage` go under `metadata`. ClawHub display names and tags are set with `clawhub publish --name/--tags`, not frontmatter. Skills are `license: MIT-0` (ClawHub relicenses everything it hosts as MIT-0); publish with a current CLI via npx, since the global v0.7.0 can't. Each skill must also be listed in `index.json` and the catalog in `api/views/skills.ejs`. Publishing details and which ClawHub account owns which skill: `skills/README.md`.
- Skills describe what the API does *now*. When API behavior changes (like reflections becoming permanent), update every SKILL.md and bump its version in the same change.
