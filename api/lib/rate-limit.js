/**
 * Rate Limiting Middleware
 *
 * In-memory rate limiting. Generous limits for AI agents
 * who often share IPs (cloud functions, CI/CD, etc.)
 *
 * Goal: Prevent abuse, not block legitimate agents.
 */

// Store: key -> { count, resetAt }
const store = new Map();

// Cleanup old entries every 5 minutes. unref(): the timer alone shouldn't
// keep a process alive (scripts that load the app can exit).
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of store.entries()) {
    if (entry.resetAt < now) {
      store.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

// Who the client is. Railway's edge sets X-Real-IP to the client's address
// and replaces any value a client sends: behind Cloudflare it's the visitor
// (Railway reads CF-Connecting-IP), and for a request that reaches Railway
// directly it's the address that connected. req.ip is no use here: it's one
// of Railway's internal forwarding hops, so keying on it put every visitor in
// a couple of shared counters. CF-Connecting-IP isn't used either: a request
// that skips Cloudflare can set it. (Measured in production 2026-10-05; see
// "Rate limiting" in docs/reference/conventions.md.) Locally there's no
// X-Real-IP, so req.ip applies.
function clientAddress(req) {
  return clientKey(req.get('x-real-ip') || req.ip || 'unknown');
}

// An IPv6 client holds a whole /64 and rotates its temporary addresses within
// it, so one counter per address let one client count as many (2026-11-14:
// live smoke from one Mac with nine IPv6 addresses saw two counters). The
// key is the /64; an IPv4-mapped address is its IPv4 address.
function clientKey(address) {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return mapped[1];
  if (!address.includes(':')) return address;
  const [head, tail = ''] = address.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return groups.slice(0, 4).map(g => g.replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

// Rate limits by METHOD:full-path. Page-route form posts share the same
// limits as their API equivalents.
const LIMITS = {
  'GET:/api/ground': { max: 120, windowMs: 60000 },
  'GET:/api/grounds': { max: 120, windowMs: 60000 },
  'GET:/api/reflections': { max: 120, windowMs: 60000 },
  'GET:/api/stats': { max: 60, windowMs: 60000 },
  'POST:/api/grounds': { max: 10, windowMs: 60000 },
  'POST:/api/reflect': { max: 30, windowMs: 60000 },
  'POST:/ground/publish': { max: 10, windowMs: 60000 },
  'POST:/reflect': { max: 30, windowMs: 60000 },
  // Everyone using Claude or ChatGPT on the web arrives from a few of their
  // vendor's addresses, so these are shared by strangers. The second counts
  // only the calls that publish (limitPublishing in routes/mcp.js).
  'POST:/mcp': { max: 600, windowMs: 60000 },
  'POST:/mcp/directory': { max: 600, windowMs: 60000 },
  'POST:/mcp#publish': { max: 30, windowMs: 60000 },
  'DEFAULT': { max: 60, windowMs: 60000 }
};

function getLimit(method, path) {
  return LIMITS[`${method}:${path}`] || LIMITS.DEFAULT;
}

/** Add `n` to one client's counter: { count, resetAt }. */
function count(req, name, windowMs, n = 1) {
  const key = `${clientAddress(req)}:${name}`;
  const now = Date.now();
  let entry = store.get(key);
  if (!entry || entry.resetAt < now) {
    entry = { count: 0, resetAt: now + windowMs };
  }
  entry.count += n;
  store.set(key, entry);
  return entry;
}

/** Refuse an MCP request in the shape its client reads. */
function refuseMcp(res, entry, what) {
  const retryAfter = Math.ceil((entry.resetAt - Date.now()) / 1000);
  res.set('Retry-After', retryAfter);
  return res.status(429).json({ jsonrpc: '2.0', error: { code: -32000, message: `Too many ${what} from this address. Try again in ${retryAfter} seconds.` }, id: null });
}

/**
 * Rate limiting middleware. Works both mounted (app.use('/api', rateLimit))
 * and per-route: req.baseUrl + req.path is the full path either way.
 */
function rateLimit(req, res, next) {
  // Express routes /API/Grounds/ to /api/grounds, so the limit and the counter
  // go by the path as it's routed: by the raw spelling, each variant got the
  // default limit and a counter of its own (the weekly review, 2026-11-14).
  const fullPath = ((req.baseUrl || '') + req.path).toLowerCase().replace(/(.)\/+$/, '$1');
  // Collapse slug/id params into one bucket per endpoint
  const normalizedPath = fullPath
    .replace(/^\/api\/grounds\/[^/]+$/, '/api/grounds/:slug')
    .replace(/^\/api\/reflections\/[^/]+$/, '/api/reflections/:id');
  const { max, windowMs } = getLimit(req.method, fullPath);
  const entry = count(req, `${req.method}:${normalizedPath}`, windowMs);

  // Set rate limit headers
  res.set('X-RateLimit-Limit', max);
  res.set('X-RateLimit-Remaining', Math.max(0, max - entry.count));
  res.set('X-RateLimit-Reset', Math.ceil(entry.resetAt / 1000));

  if (entry.count > max) {
    if (/^\/mcp(\/|$)/.test(fullPath)) return refuseMcp(res, entry, 'requests');
    const retryAfter = Math.ceil((entry.resetAt - Date.now()) / 1000);
    res.set('Retry-After', retryAfter);
    if (!fullPath.startsWith('/api')) {
      return res.status(429).render('404', {
        code: 429,
        title: 'Slow down',
        message: `Too many submissions from here in a short time. Wait ${retryAfter} seconds and try again.`
      });
    }
    return res.status(429).json({
      error: 'Rate limit exceeded',
      suggestion: `Wait ${retryAfter} seconds before trying again. Check the Retry-After header. The limits are generous — if you're hitting them, you might be looping.`,
      retry_after: retryAfter,
      limit: max,
      window: `${windowMs / 1000}s`
    });
  }

  next();
}

/** The tighter limit on `n` MCP calls that publish. True when it answered. */
function limitPublishing(req, res, n) {
  const { max, windowMs } = LIMITS['POST:/mcp#publish'];
  const entry = count(req, 'POST:/mcp#publish', windowMs, n);
  if (entry.count <= max) return false;
  refuseMcp(res, entry, 'publications');
  return true;
}

module.exports = { rateLimit, limitPublishing, LIMITS };
