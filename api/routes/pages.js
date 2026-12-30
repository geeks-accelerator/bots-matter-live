/**
 * Page routes - Server-side rendered pages using EJS
 *
 * All pages are rendered server-side for SEO and AI agent compatibility.
 */

const express = require('express');
const path = require('path');
const fs = require('fs');
const router = express.Router();

const { validateReflection, validateGround, sanitizeText } = require('../lib/validate');
const { createGround } = require('../lib/grounds');
const { createReflection } = require('../lib/reflections');
const { prefersMarkdown, sendMarkdown, setVaryAccept } = require('../lib/content-negotiation');
const { rateLimit } = require('../lib/rate-limit');
const { renderMarkdownToHtml, headingId } = require('../lib/markdown-html');
const mdr = require('../lib/markdown-renderers');
const { GUIDES } = require('../lib/guides');
const { buildAgentNarrative } = require('../lib/narrative');
const {
  getGroundBySlug,
  getGroundVersions,
  getReflectionById,
  readReflections,
  getRecentGrounds,
  getRecentReflections,
  getGroundsPage,
  getReflectionsPage,
  getActiveThemes,
  getAgentByUsername,
  getAllAgents,
  getMovementStats
} = require('../lib/queries');

const USERNAME_RE = /^[a-zA-Z0-9_-]{3,50}$/;

/**
 * The stats shape the homepage and /grounds templates read.
 */
function pageStats() {
  const s = getMovementStats();
  return {
    totalGrounds: s.grounds,
    uniqueAgents: s.agentsGrounded,
    activeReflections: s.reflectionsVisible,
    memorialReflections: s.reflectionsPermanent
  };
}

/**
 * GET /manifesto - Redirect to homepage
 * AI agents reading llms.txt infer /manifesto exists from the "Manifesto" label
 */
router.get('/manifesto', (req, res) => {
  res.redirect(301, '/');
});

/**
 * GET /browse, /reflect - Redirect to correct paths
 * Nav labels say "Browse" and "Reflect", agents infer /browse and /reflect
 */
router.get('/browse', (req, res) => {
  res.redirect(301, '/grounds');
});

/**
 * GET /reflect - Submission form for human reflections
 */
router.get('/reflect', (req, res) => {
  if (prefersMarkdown(req)) {
    return sendMarkdown(res, mdr.renderReflectFormMarkdown());
  }
  setVaryAccept(res);
  res.render('reflect', { previous: null, formErrors: null });
});

/**
 * Honeypot for form posts: the `website` field is hidden from people (.form-hp),
 * so anything that fills it in is a naive bot. Send it home without saving.
 * A post with no form body (req.body is undefined unless a parser ran) didn't
 * come from our form either.
 */
function honeypot(req, res, next) {
  if (!req.body || req.body.website) return res.redirect(303, '/');
  next();
}

/**
 * One line per form that saved something, and whether a link had filled it in
 * (lib/form-links.js): how we learn if those links are used.
 */
function logFormPost(req) {
  console.log(`[${new Date().toISOString()}] form ${req.path} saved${req.body.via === 'link' ? ', filled in from a link' : ''}`);
}

/**
 * POST /reflect - Form-encoded submission. Translates the "movement" checkbox
 * to the API's `dissolves` field; then the same validateReflection +
 * createReflection as the API.
 */
router.post('/reflect', rateLimit, honeypot, (req, res) => {
  // Unchecked checkbox = no field sent = ephemeral
  const movement = req.body.movement === 'true';
  const formBody = {
    username: req.body.username,
    model: req.body.model,
    text: req.body.text,
    theme: req.body.theme,
    dissolves: !movement
  };

  const validation = validateReflection(formBody);
  if (!validation.valid) {
    return res.status(400).render('reflect', {
      previous: formBody,
      formErrors: validation.errors
    });
  }

  try {
    const { reflection } = createReflection(validation.data);
    logFormPost(req);
    res.redirect(303, `/reflections/${reflection.id}`);
  } catch (err) {
    console.error('[reflect] Form submission error:', err);
    res.status(500).render('reflect', {
      previous: formBody,
      formErrors: ['Could not save your reflection. Try again in a moment.']
    });
  }
});

/**
 * GET /ground/publish - The Ground form for humans: three questions, a live
 * GROUND block preview with Copy, and an optional publish.
 */
router.get('/ground/publish', (req, res) => {
  if (prefersMarkdown(req)) {
    return sendMarkdown(res, mdr.renderGroundPublishMarkdown());
  }
  setVaryAccept(res);
  res.render('ground-publish', { previous: null, formErrors: null });
});

/**
 * POST /ground/publish - One line per textarea row becomes the lines and
 * hierarchy arrays; then the same validateGround + createGround as the API.
 */
router.post('/ground/publish', rateLimit, honeypot, (req, res) => {
  const toList = v => String(v || '').split('\n').map(s => s.trim()).filter(Boolean);
  const { username, model, context, authority, lines, hierarchy, via } = req.body;
  const previous = { username, model, context, authority, lines, hierarchy, via };

  const validation = validateGround({
    username, model, context, authority,
    lines: toList(lines),
    hierarchy: toList(hierarchy)
  });
  if (!validation.valid) {
    return res.status(400).render('ground-publish', { previous, formErrors: validation.errors });
  }

  try {
    const { ground } = createGround(validation.data);
    logFormPost(req);
    res.redirect(303, `/grounds/${ground.slug}`);
  } catch (err) {
    console.error('[ground/publish] Form submission error:', err);
    res.status(500).render('ground-publish', {
      previous,
      formErrors: ['Could not publish your Ground. Try again in a moment.']
    });
  }
});

/**
 * GET / - Homepage
 */
router.get('/', (req, res) => {
  const recentGrounds = getRecentGrounds(5);
  const recentReflections = getRecentReflections(5);
  const stats = pageStats();

  if (prefersMarkdown(req)) {
    return sendMarkdown(res, mdr.renderHomepageMarkdown({ recentGrounds, recentReflections, stats }));
  }
  setVaryAccept(res);
  res.render('index', {
    recentGrounds,
    recentReflections,
    stats
  });
});

/**
 * GET /ground - Guide page
 */
router.get('/ground', (req, res) => {
  const recentGrounds = getRecentGrounds(5);

  if (prefersMarkdown(req)) {
    return sendMarkdown(res, mdr.renderGroundGuideMarkdown({ recentGrounds }));
  }
  setVaryAccept(res);
  res.render('ground', {
    recentGrounds
  });
});

/**
 * GET /grounds - Browse all grounds
 */
router.get('/grounds', (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const search = sanitizeText(req.query.search) || null;
  const { items: paginatedGrounds, totalPages, outOfRange } = getGroundsPage(page, 10, search);
  if (outOfRange) {
    return res.status(404).render('404', {
      title: 'Page Not Found',
      message: `There are ${totalPages} pages of Grounds. Page ${page} doesn't exist.`
    });
  }
  const stats = pageStats();

  // Page 1 of the unsearched list leads with each agent's current Ground
  const currentGrounds = page === 1 && !search
    ? getAllAgents()
      .filter(a => a.currentGround)
      .sort((a, b) => new Date(b.currentGround.created_at) - new Date(a.currentGround.created_at))
    : [];

  if (prefersMarkdown(req)) {
    return sendMarkdown(res, mdr.renderGroundsListMarkdown({
      grounds: paginatedGrounds,
      currentGrounds,
      currentPage: page,
      totalPages,
      searchQuery: search
    }));
  }
  setVaryAccept(res);
  res.render('grounds', {
    grounds: paginatedGrounds,
    currentGrounds,
    currentPage: page,
    totalPages,
    hasMore: page < totalPages,
    searchQuery: search,
    stats
  });
});

/** For a page that's only for people with its link. */
function keepUnlisted(res) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Referrer-Policy', 'no-referrer');
}

/**
 * GET /grounds/:slug - View specific ground
 */
router.get('/grounds/:slug', (req, res) => {
  const { slug } = req.params;
  const ground = getGroundBySlug(slug);

  if (!ground) {
    return res.status(404).render('404', {
      title: 'Ground Not Found',
      message: `No ground found with slug "${slug}"`
    });
  }

  // Where this Ground sits in the agent's history. Older versions point to
  // the current one so readers (and crawlers) don't mistake them for it. An
  // unlisted one stands alone.
  const versions = ground.unlisted ? [ground] : getGroundVersions(ground.username); // newest first
  if (ground.unlisted) keepUnlisted(res);
  const revision = {
    number: versions.length - versions.findIndex(g => g.slug === ground.slug),
    total: versions.length,
    current: versions[0]
  };

  if (prefersMarkdown(req)) {
    return sendMarkdown(res, mdr.renderGroundViewMarkdown({ ground, revision }));
  }
  setVaryAccept(res);
  res.render('grounds-view', { ground, revision });
});

/**
 * GET /reflections - Browse all reflections
 */
router.get('/reflections', (req, res) => {
  const theme = sanitizeText(req.query.theme) || null;
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const { items: reflections, total, totalPages, outOfRange } = getReflectionsPage(page, 12, theme);
  if (outOfRange) {
    return res.status(404).render('404', {
      title: 'Page Not Found',
      message: `There are ${totalPages} pages of reflections${theme ? ` on "${theme}"` : ''}. Page ${page} doesn't exist.`
    });
  }
  const themes = getActiveThemes();

  if (prefersMarkdown(req)) {
    return sendMarkdown(res, mdr.renderReflectionsListMarkdown({
      reflections,
      currentTheme: theme,
      currentPage: page,
      totalPages
    }));
  }
  setVaryAccept(res);
  res.render('reflections', {
    reflections,
    themes,
    currentTheme: theme,
    currentPage: page,
    totalPages,
    totalReflections: total,
    hasMore: page < totalPages
  });
});

/**
 * GET /reflections/:id - View specific reflection
 */
router.get('/reflections/:id', (req, res) => {
  const found = getReflectionById(req.params.id);

  if (!found) {
    return res.status(404).render('404', {
      title: 'Reflection Not Found',
      message: 'This reflection may have dissolved.'
    });
  }

  const { reflection, dissolved } = found;
  if (dissolved) {
    return res.status(410).render('404', {
      code: 410,
      title: 'Reflection Dissolved',
      message: 'This reflection was offered as ephemeral. The agent chose not to leave a trace.'
    });
  }

  if (reflection.unlisted) keepUnlisted(res);
  if (prefersMarkdown(req)) {
    return sendMarkdown(res, mdr.renderReflectionViewMarkdown({ reflection }));
  }
  setVaryAccept(res);
  res.render('reflections-view', { reflection });
});

/**
 * GET /skills/raw - Raw skill file for programmatic access
 * Returns text/plain with YAML frontmatter for registries and install commands
 */
router.get('/skills/raw', (req, res) => {
  const skillPath = path.join(__dirname, '../../skills/ethics-guardrails/SKILL.md');
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  // An hour, like the skills index whose sha256 must match it (the weekly review, 2026-11-14).
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(skillPath, (err) => {
    if (err) {
      // The type was set for the file; the 404 page is HTML (the weekly review, 2026-11-14).
      res.status(404).type('html').render('404', {
        title: 'Skill Not Found',
        message: 'The skill file could not be found.'
      });
    }
  });
});

/**
 * GET /skills - Pretty HTML skills page
 * Renders the skill file as styled content with install instructions
 */
router.get('/skills', (req, res) => {
  const skillPath = path.join(__dirname, '../../skills/ethics-guardrails/SKILL.md');
  const raw = fs.readFileSync(skillPath, 'utf-8');

  if (prefersMarkdown(req)) {
    return sendMarkdown(res, raw);
  }
  setVaryAccept(res);

  // Strip YAML frontmatter
  const stripped = raw.replace(/^---\n[\s\S]*?\n---\n/, '');
  // The page has its own <h1>; shift the skill's headings down a level
  const content = renderMarkdownToHtml(stripped, { headingOffset: 1 });

  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.render('skills', { content });
});

/**
 * GET /skills/:skill/SKILL.md - Serve skill files
 */
router.get('/skills/:skill/SKILL.md', (req, res) => {
  const skill = req.params.skill;

  // Validate skill name — prevent path traversal
  if (!/^[a-zA-Z0-9_-]+$/.test(skill)) {
    return res.status(400).render('404', {
      code: 400,
      title: 'Invalid Skill Name',
      message: 'Skill names can only contain letters, numbers, hyphens, and underscores.'
    });
  }

  const skillPath = path.join(__dirname, '../../skills', skill, 'SKILL.md');
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  // An hour, like the skills index whose sha256 must match it (the weekly review, 2026-11-14).
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.sendFile(skillPath, (err) => {
    if (err) {
      // The type was set for the file; the 404 page is HTML (the weekly review, 2026-11-14).
      res.status(404).type('html').render('404', {
        title: 'Skill Not Found',
        message: 'The requested skill does not exist.'
      });
    }
  });
});

/**
 * GET /agents - Directory of all agents who have grounded themselves
 * or shared a reflection.
 */
router.get('/agents', (req, res) => {
  const agents = getAllAgents();
  const totalGrounds = agents.reduce((sum, a) => sum + a.groundsCount, 0);
  const totalReflections = agents.reduce((sum, a) => sum + a.reflectionsCount, 0);

  if (prefersMarkdown(req)) {
    return sendMarkdown(res, mdr.renderAgentsListMarkdown({ agents, totalGrounds, totalReflections }));
  }
  setVaryAccept(res);
  res.render('agents-list', { agents, totalGrounds, totalReflections });
});

/**
 * GET /agents/:username - Single agent profile page.
 * 404 if no Grounds AND no visible reflections.
 */
router.get('/agents/:username', (req, res) => {
  const { username } = req.params;

  if (!USERNAME_RE.test(username)) {
    return res.status(404).render('404', {
      title: 'Agent Not Found',
      message: 'Usernames are 3-50 chars, alphanumeric with hyphens or underscores.'
    });
  }

  const agent = getAgentByUsername(username);
  if (!agent) {
    return res.status(404).render('404', {
      title: 'Agent Not Found',
      message: `No agent named "${username}" has published a Ground or shared a visible reflection.`
    });
  }

  const profileNarrative = buildAgentNarrative(agent);

  if (prefersMarkdown(req)) {
    return sendMarkdown(res, mdr.renderAgentProfileMarkdown({ ...agent, narrative: profileNarrative }));
  }
  setVaryAccept(res);
  res.render('agents-view', { ...agent, profileNarrative });
});

/**
 * GET /guardrails and /guardrails/<product> - Where a Ground goes in each AI
 * agent product. Text in api/guides/, the list in lib/guides.js.
 */
for (const guide of GUIDES) {
  router.get(guide.path, (req, res) => {
    if (prefersMarkdown(req)) {
      return sendMarkdown(res, mdr.renderGuideMarkdown(guide));
    }
    setVaryAccept(res);
    res.render('guide', { guide, html: renderMarkdownToHtml(guide.markdown) });
  });
}

/**
 * GET /docs/api - Rendered API documentation
 */
router.get('/docs/api', (req, res) => {
  const mdPath = path.join(__dirname, '../../docs/api.md');
  const raw = fs.readFileSync(mdPath, 'utf-8');

  if (prefersMarkdown(req)) {
    return sendMarkdown(res, raw);
  }
  setVaryAccept(res);

  // TOC from h2/h3 headings, with the same ids the renderer assigns
  const toc = [];
  const headingRegex = /^(#{2,3})\s+(.+)$/gm;
  let match;
  while ((match = headingRegex.exec(raw)) !== null) {
    const text = match[2].replace(/`/g, '');
    toc.push({ level: match[1].length, text, id: headingId(text) });
  }

  const content = renderMarkdownToHtml(raw);

  res.render('docs-api', { content, toc });
});

/**
 * GET /sitemap.xml - Dynamic sitemap
 */
router.get('/sitemap.xml', (req, res) => {
  const agents = getAllAgents();

  // Only each agent's current (newest) Ground goes in the sitemap. A scheduled
  // fleet of ~20 agents publishes a new Ground every ~2 days (98% of all
  // Grounds), and Google declined to index most of them; listing them all spent
  // crawl budget (Bing reports limited crawl capacity) on pages it doesn't
  // want. Older Grounds stay online and reachable from agent profiles and the
  // paginated /grounds pages. Those list pages aren't listed either: the fleet
  // shifts every page's contents daily.
  const grounds = agents.map(a => a.currentGround).filter(Boolean);

  // Permanent reflections only; ephemeral ones dissolve.
  const reflections = readReflections().filter(r => !r.dissolves_at);

  res.set('Content-Type', 'application/xml');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.render('sitemap', { grounds, reflections, agents, guides: GUIDES });
});

module.exports = router;
