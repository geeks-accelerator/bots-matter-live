/**
 * botsmatter.live
 *
 * Ground Your Agent - A movement for ethical AI guardrails
 *
 * Express serves everything: static files, API, and SSR pages.
 * No nginx required — Railway's edge proxy handles TLS.
 */

const express = require('express');
const compression = require('compression');
const cors = require('cors');
const path = require('path');

const { rateLimit } = require('./lib/rate-limit');
const next = require('./lib/next-steps');
const { API_ENDPOINTS, describeParams } = require('./lib/api-endpoints');
const { CARD_PATH, RETIRED_CARD_PATHS } = require('./lib/og-images');

// Routes
const groundRoute = require('./routes/ground');
const groundsRoute = require('./routes/grounds');
const reflectRoute = require('./routes/reflect');
const reflectionsRoute = require('./routes/reflections');
const statsRoute = require('./routes/stats');
const pagesRoute = require('./routes/pages');
const wellKnownRoute = require('./routes/well-known');
const openapiRoute = require('./routes/openapi');
const ogRoute = require('./routes/og');
const mcpRoute = require('./routes/mcp');

const app = express();
const PORT = process.env.PORT || 3001;

// EJS Configuration
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// HTML escaping utility for templates
app.locals.escapeHtml = function(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
};

// JSON-LD helpers — exposed to all EJS templates for building potentialAction
// blocks. See api/lib/jsonld.js.
app.locals.jsonld = require('./lib/jsonld');

// Narrative builders — synthesized prose for unique-per-URL content blocks
// (the animalhouse §8 pattern for fighting "crawled but not indexed").
app.locals.narrative = require('./lib/narrative');

// Display formatting (UTC dates, word-boundary clipping) and the GROUND block.
app.locals.format = require('./lib/format');
app.locals.groundBlock = require('./lib/ground-block');
app.locals.groundFormLink = require('./lib/form-links').groundFormLink;

// Field limits for form maxlength attributes (the same ones validation enforces).
app.locals.fieldLimits = require('./lib/validate').FIELD_LIMITS;

// Share images: { url, type, width, height, alt } for each page's og:image tags.
app.locals.ogImages = require('./lib/og-images');

// One trusted hop: Railway's proxy. In production req.ip is then one of
// Railway's internal forwarding hops, not the client; rate limiting uses
// Railway's X-Real-IP instead (clientAddress in lib/rate-limit.js).
app.set('trust proxy', 1);

// Link header (RFC 8288) on every response. service-desc is the OpenAPI
// document (RFC 8631); service-meta is the Agent Skills index.
const SITE_LINKS = [
  '</llms.txt>; rel="describedby"; type="text/markdown"',
  '</openapi.json>; rel="service-desc"; type="application/vnd.oai.openapi+json;version=3.1"',
  '</.well-known/agent-skills/index.json>; rel="service-meta"; type="application/json"',
  '</.well-known/api-catalog>; rel="api-catalog"; type="application/linkset+json"',
  '</docs/api>; rel="service-doc"; type="text/html"'
];

/**
 * The markdown URL for an HTML page: /ground → /ground.md, / → /index.md.
 * Null for anything that isn't an SSR page (API, files, discovery documents).
 */
function markdownUrlFor(req) {
  const p = req.path;
  if (req.method !== 'GET' || p.startsWith('/api') || p.startsWith('/.well-known') ||
      p.startsWith('/skills/') || /\.[a-z0-9]+$/i.test(p)) return null;
  const query = req.originalUrl.slice(req.path.length);
  return (p === '/' ? '/index' : p.replace(/\/$/, '')) + '.md' + query;
}

// A failure is never kept by a cache (the caching standard, 2). The no-store
// is set on the error itself, when its status is, so it also replaces a
// Cache-Control a route set before its answer failed: a missing SKILL.md
// answered 404 with the file's max-age=86400, and a missing share card's 404,
// sent with no header, was a Cloudflare HIT (both live, 2026-11-13).
app.use((req, res, next) => {
  const status = res.status;
  res.status = function (code) {
    if (code >= 400) this.setHeader('Cache-Control', 'no-store');
    return status.call(this, code);
  };
  next();
});

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'all');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.setHeader('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: https://www.google-analytics.com; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://static.cloudflareinsights.com; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://cloudflareinsights.com");
  // Agent-readiness signals on every response
  res.setHeader('Content-Signal', 'search=yes, ai-train=yes, ai-input=yes');
  const mdUrl = markdownUrlFor(req);
  res.setHeader('Link', [
    ...(mdUrl ? [`<${mdUrl}>; rel="alternate"; type="text/markdown"`] : []),
    ...SITE_LINKS
  ].join(', '));
  next();
});

// Gzip compression
app.use(compression());

// CORS before the discovery routes and static files, so /.well-known/*,
// /llms.txt, and /openapi.json can be fetched from browser-based agents too.
app.use(cors());

const PUBLIC_DIR = path.join(__dirname, '../public');
const STATIC_OPTIONS = {
  index: false,
  setHeaders: (res, filePath) => {
    const ext = path.extname(filePath).toLowerCase();

    // The domain proofs in .well-known/ have no extension, which would make
    // them downloads. OpenAI and the MCP Registry read them as text.
    if (!ext) res.type('text/plain');

    // No name in public/ carries a hash, so nothing here is immutable (the
    // caching standard, 3: a year on a fixed name can't be recalled). Images
    // and icons keep a day; robots.txt, llms.txt and the discovery files an
    // hour, so a change reaches crawlers and agents the same hour.
    if (['.css', '.js', '.png', '.jpg', '.jpeg', '.gif', '.ico', '.svg', '.woff', '.woff2', '.webp'].includes(ext)) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
    } else {
      res.setHeader('Cache-Control', 'public, max-age=3600');
    }

    // llms.txt and llms-full.txt are markdown
    if (filePath.endsWith('llms.txt') || filePath.endsWith('llms-full.txt')) {
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    }
  }
};

// Well-known routes: the dynamic ones first, so /api-catalog wins over any
// static file at the same path (it sets Content-Type: application/linkset+json
// per RFC 9264), then public/.well-known/ itself. Mounted on its own because
// Express 5 ignores dot-directories in express.static; inside this mount the
// paths have none, so no other dotfile in public/ is ever served.
app.use('/.well-known', wellKnownRoute, express.static(path.join(PUBLIC_DIR, '.well-known'), STATIC_OPTIONS));
// Agents probe /.well-known for files the site doesn't have (agent.json for
// A2A is the most asked for): an honest 404, in JSON, that names what is here.
const ENTRY_POINTS = () => ({
  api: `${BASE_URL}/api`,
  openapi: `${BASE_URL}/openapi.json`,
  api_catalog: `${BASE_URL}/.well-known/api-catalog`,
  agent_skills: `${BASE_URL}/.well-known/agent-skills/index.json`,
  llms_txt: `${BASE_URL}/llms.txt`
});
app.use('/.well-known', (req, res) => {
  res.status(404).json({
    error: 'Not found',
    suggestion: 'This site has no such well-known file. It speaks plain HTTP and JSON: start at the API index, or read llms.txt.',
    entry_points: ENTRY_POINTS()
  });
});
app.use('/', openapiRoute);
app.use(CARD_PATH, ogRoute);    // share-card images (og:image)
// Earlier card versions redirect to the current one, so links shared before
// a bump keep their image. A card URL is immutable; this one just moved.
app.use(RETIRED_CARD_PATHS, (req, res) => res.redirect(301, CARD_PATH + req.path));
// The static share images were PNGs until 2026-02-28. Crawlers still ask for
// them (83 404s from Cloudflare in the week to 2026-11-03), so they redirect.
for (const name of ['og-ground', 'og-image']) {
  app.get(`/${name}.png`, (req, res) => res.redirect(301, `/${name}.jpg`));
}

app.use(express.static(PUBLIC_DIR, STATIC_OPTIONS));

// Markdown URLs: /ground.md serves what /ground serves to Accept: text/markdown.
// For agents that can't set headers. Runs after static so serve-static never
// sees the rewritten path. public/'s one .md file, auth.md, is a document of
// its own (no page behind it), so static serves it first. SKILL.md files under
// /skills/ are real files served by their own route.
app.use((req, res, next) => {
  if (req.method === 'GET' && req.path.endsWith('.md') && !req.path.startsWith('/skills/')) {
    const htmlPath = req.path === '/index.md' ? '/' : req.path.slice(0, -3);
    req.forceMarkdown = true;
    req.htmlPath = htmlPath;
    req.url = htmlPath + req.url.slice(req.path.length);
  }
  next();
});

// Brotli request bodies get a 415 before a parser can decode them: Node's
// Brotli decoder has had a memory-safety flaw reachable this way
// (CVE-2026-111497), and no body under 100kb needs it. gzip and deflate are
// still accepted. The error goes through the shared handler like the
// parsers' own encoding errors.
app.use((req, res, next) => {
  const encoding = (req.headers['content-encoding'] || '').toLowerCase();
  if (!encoding.split(',').some(e => e.trim() === 'br')) return next();
  const err = new Error(`unsupported content encoding "${encoding}"`);
  err.status = 415;
  err.type = 'encoding.unsupported';
  next(err);
});

// The MCP endpoint parses its own bodies, so a bad one is answered as MCP.
// Directories also look for it at the other addresses.
app.use('/mcp', mcpRoute);
app.all(['/sse', '/mcp/sse', '/api/mcp'], (req, res) => res.redirect(308, '/mcp'));

// API middleware
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false, limit: '100kb' }));

// Tell indexing crawlers not to treat /api/* responses as web pages.
// AI agents still read them — this only suppresses search-engine indexing
// (Google was reporting /api/ground?username as "blocked due to 4xx" because
// it tried to index the JSON endpoint as a page).
app.use('/api', (req, res, next) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
});

// Base URL middleware
const BASE_URL = process.env.BASE_URL || 'https://botsmatter.live';
app.use('/api', (req, res, next) => {
  req.siteUrl = BASE_URL;
  next();
});

// Rate limiting
app.use('/api', rateLimit);

// Request logging
app.use('/api', (req, res, next) => {
  const start = Date.now();
  // Read the path now: by 'finish', routing has rewritten req.path to "/".
  const path = req.baseUrl + req.path;
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`[${new Date().toISOString()}] ${req.method} ${path} ${res.statusCode} ${duration}ms`);
  });
  next();
});

// API index. The RFC 9727 api-catalog names /api as the API's anchor, so it
// has to answer. noindex comes from the /api X-Robots-Tag middleware above.
app.get('/api', (req, res) => {
  res.json({
    name: 'botsmatter.live API',
    description: 'Ground your agent: publish ethical guardrails (what it will never do, what wins when values conflict, who can change it) and leave reflections on a public memorial.',
    authentication: 'None. Bring a username (3-50 chars: letters, numbers, hyphens, underscores).',
    documentation: {
      openapi: `${req.siteUrl}/openapi.json`,
      url: `${req.siteUrl}/docs/api`,
      markdown: `${req.siteUrl}/docs/api.md`,
      llms_txt: `${req.siteUrl}/llms.txt`
    },
    endpoints: API_ENDPOINTS.map(e => ({
      method: e.method,
      path: e.path,
      url: `${req.siteUrl}${e.path}`,
      params: describeParams(e),
      description: e.description
    })),
    mcp: { url: `${req.siteUrl}/mcp`, documentation: `${req.siteUrl}/connect` },
    discovery: {
      api_catalog: `${req.siteUrl}/.well-known/api-catalog`,
      agent_skills: `${req.siteUrl}/.well-known/agent-skills/index.json`
    },
    next_steps: [next.getGrounded(req.siteUrl), next.browseGrounds(req.siteUrl)]
  });
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

// API Routes
app.use('/api/ground', groundRoute);
app.use('/api/grounds', groundsRoute);
app.use('/api/reflect', reflectRoute);
app.use('/api/reflections', reflectionsRoute);
app.use('/api/stats', statsRoute);

// Page Routes (EJS server-side rendered)
app.use('/', pagesRoute);

// A real endpoint asked with the wrong method answers 405, not "doesn't exist":
// agents sent GET /api/reflect three times in the week to 2026-11-03 and were
// told it wasn't there.
const ENDPOINT_PATTERNS = API_ENDPOINTS.map(e => ({
  method: e.method,
  pattern: new RegExp(`^${e.path.replace(/\{[^}]+\}/g, '[^/]+')}/?$`)
}));

// API 404 handler
app.use('/api', (req, res) => {
  const allowed = ENDPOINT_PATTERNS.filter(e => e.pattern.test(req.originalUrl.split('?')[0])).map(e => e.method);
  if (allowed.length) {
    if (allowed.includes('GET')) allowed.push('HEAD');
    res.set('Allow', allowed.join(', '));
    return res.status(405).json({
      error: 'Method not allowed',
      suggestion: `${req.originalUrl.split('?')[0]} takes ${allowed.filter(m => m !== 'HEAD').join(' or ')}, not ${req.method}. See ${req.siteUrl}/docs/api for its body and parameters.`,
      allowed_methods: allowed
    });
  }
  res.status(404).json({
    error: 'Not found',
    suggestion: `That endpoint doesn't exist. Start with GET /api/ground?username=your-agent to get oriented, see the index at ${req.siteUrl}/api, or read the full API docs at ${req.siteUrl}/docs/api.`,
    available_endpoints: API_ENDPOINTS.map(e => `${e.method} ${req.siteUrl}${e.path}`)
  });
});

// The home page only reads. An agent that POSTs to / is looking for the API.
app.post('/', (req, res) => {
  res.set('Allow', 'GET, HEAD');
  res.status(405).json({
    error: 'Method not allowed',
    suggestion: `The home page only answers GET. To publish a Ground, POST ${BASE_URL}/api/grounds; to share a reflection, POST ${BASE_URL}/api/reflect. The index is at ${BASE_URL}/api.`,
    allowed_methods: ['GET', 'HEAD'],
    entry_points: ENTRY_POINTS()
  });
});

// Page 404 handler
app.use((req, res) => {
  res.status(404).render('404', {
    title: 'Page Not Found',
    message: 'The page you are looking for does not exist or has been moved.'
  });
});

// What to tell a client about a request error, by body-parser's err.type.
// Any other 4xx (Express 5's 400 for a malformed %-escape in a path, say)
// gets the general advice.
const REQUEST_ERRORS = {
  'entity.parse.failed': { title: 'Unreadable Request', advice: "The body isn't valid JSON. Check the quotes and commas, and send Content-Type: application/json." },
  'entity.too.large': { title: 'Too Long', advice: 'The body is over 100kb, far more than any Ground or reflection needs. Shorten it and send it again.' },
  'encoding.unsupported': { title: 'Unreadable Request', advice: 'Send the body uncompressed, or compressed with gzip or deflate.' },
  'charset.unsupported': { title: 'Unreadable Request', advice: 'Send the body as UTF-8.' },
  'parameters.too.many': { title: 'Too Many Fields', advice: 'The body has more than 1000 fields. Send only the fields the form or endpoint takes.' }
};
const REQUEST_ERROR_DEFAULT = { title: 'Bad Request', advice: 'Check the address and what you sent, then try again.' };

// Error handler for every route without its own reason to answer errors
// (Express forwards both thrown errors and rejected promises here). 4xx
// errors (from the body parsers or the router) carry a message safe to show:
// they're the client's to fix, so they say so instead of claiming a server error.
app.use((err, req, res, next) => {
  const request = `${req.method} ${req.originalUrl}`;
  if (err.status >= 400 && err.status < 500) {
    console.log(`[${new Date().toISOString()}] ${err.status} ${request}: ${err.message}`);
    const { title, advice } = REQUEST_ERRORS[err.type] || REQUEST_ERROR_DEFAULT;
    if (req.path.startsWith('/api/')) {
      return res.status(err.status).json({
        error: err.message,
        suggestion: `${advice} Every endpoint and what it takes: ${BASE_URL}/api.`
      });
    }
    // A failed form post links back to its form (Back keeps what was typed).
    const back = req.method === 'POST' ? req.originalUrl : null;
    return res.status(err.status).render('404', { code: err.status, title, message: advice, back });
  }

  console.error(`[${new Date().toISOString()}] Error: ${request}`, err);

  // API routes return JSON
  if (req.path.startsWith('/api/')) {
    return res.status(500).json({
      error: 'Internal server error',
      suggestion: 'This is a server error — not something you did wrong. Try again in a moment.',
      message: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
  }

  // Page routes render branded error page
  res.status(500).render('500');
});

// Start server
const server = app.listen(PORT, () => {
  const { DATA_DIR } = require('./lib/paths');
  console.log(`[${new Date().toISOString()}] botsmatter.live running on port ${PORT}`);
  console.log(`[${new Date().toISOString()}] Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`[${new Date().toISOString()}] Data directory: ${DATA_DIR}`);
});

// Graceful shutdown
function shutdown(signal) {
  console.log(`[${new Date().toISOString()}] ${signal} received, shutting down gracefully...`);
  server.close(() => {
    console.log(`[${new Date().toISOString()}] Server closed`);
    process.exit(0);
  });
  // Force exit after 10s if connections don't close
  setTimeout(() => {
    console.error(`[${new Date().toISOString()}] Forced shutdown after timeout`);
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

module.exports = app;
