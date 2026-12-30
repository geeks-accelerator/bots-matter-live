#!/usr/bin/env node
/**
 * Smoke-check a running site over HTTP: every page type and its markdown
 * version, the API and discovery documents, the MCP endpoint, share cards, and
 * rate limiting. Saves nothing (GET, HEAD, MCP tools that only read, and
 * one publication that must be refused), so it is safe against production.
 *
 *   npm run smoke                              # http://localhost:3001
 *   npm run smoke -- https://botsmatter.live
 *
 * Entity pages (a Ground, its agent, a memorial reflection) are found through
 * the API; with no data, those checks are reported as skipped. Exits 1 on any
 * failure.
 */

const { RETIRED_CARD_PATHS } = require('../api/lib/og-images');
const { GUIDES } = require('../api/lib/guides');

const base = (process.argv[2] || 'http://localhost:3001').replace(/\/$/, '');

let failures = 0;
let skips = 0;

function check(label, ok, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? `  (${detail})` : ''}`);
}

function skip(label, why) {
  skips++;
  console.log(`skip ${label}  (${why})`);
}

async function get(path, headers = {}) {
  const res = await fetch(base + path, { headers, redirect: 'manual' });
  const body = Buffer.from(await res.arrayBuffer());
  return { status: res.status, headers: res.headers, body, text: () => body.toString('utf8') };
}

const type = r => r.headers.get('content-type') || '';
const cacheControl = r => r.headers.get('cache-control') || '';
// The caching standard (docs/standard-caching.md in the agents repo): a
// failure is never kept, and a year's life only on a name that changes with
// its content (the share cards, versioned by CARD_PATH).
const noStore = r => /no-store/.test(cacheControl(r));
const maxAge = r => Number((cacheControl(r).match(/(?:^|[\s,])max-age=(\d+)/) || [])[1] ?? NaN);
const json = r => JSON.parse(r.text());

function meta(html, name) {
  const m = html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`));
  return m ? m[1].replace(/&amp;/g, '&') : null;
}

// Width and height from a JPEG's start-of-frame marker.
function jpegSize(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  for (let i = 2; i + 9 < buf.length;) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + buf.readUInt16BE(i + 2);
  }
  return null;
}

async function page(path, { status = 200 } = {}) {
  const r = await get(path);
  const html = r.text();
  check(`page ${path}`, r.status === status && type(r).startsWith('text/html'), `${r.status} ${type(r)}`);
  if (status >= 400) check(`  no-store`, noStore(r), cacheControl(r) || 'no Cache-Control');
  if (status !== 200) return null;
  check(`  Vary: Accept`, /accept/i.test(r.headers.get('vary') || ''));
  check(`  Link header has service-desc and a markdown alternate`,
    /rel="service-desc"/.test(r.headers.get('link') || '') && /rel="alternate"; type="text\/markdown"/.test(r.headers.get('link') || ''));
  check(`  canonical`, /<link rel="canonical" href="https?:\/\/[^"]+">/.test(html));
  const img = meta(html, 'og:image');
  const tagsOk = img && meta(html, 'og:image:type') === 'image/jpeg' && meta(html, 'og:image:width') === '1200'
    && meta(html, 'og:image:height') === '630' && !!meta(html, 'og:image:alt') && meta(html, 'twitter:image') === img;
  check(`  og:image tags`, tagsOk, img || 'missing');
  return img;
}

async function markdown(path) {
  const r = await get(path);
  check(`markdown ${path}`, r.status === 200 && type(r).startsWith('text/markdown'), `${r.status} ${type(r)}`);
}

// Share images are absolute production URLs; check them on the site under test.
async function image(url, label) {
  if (!url) return check(`image ${label}`, false, 'the page has no og:image');
  const path = new URL(url).pathname;
  const r = await get(path);
  const size = jpegSize(r.body);
  // A card's URL is versioned by hand, so it keeps a year; the static
  // fallback images keep their fixed names, so never.
  const immutable = /immutable/.test(cacheControl(r));
  const card = path.startsWith('/og/');
  check(`image ${label} ${path}`, r.status === 200 && type(r) === 'image/jpeg' && size && size.width === 1200 && size.height === 630 && immutable === card,
    `${r.status} ${type(r)} ${size ? `${size.width}x${size.height}` : 'not a JPEG'} ${Math.round(r.body.length / 1024)}KB ${cacheControl(r)}`);
}

// One request on its own connection: fetch would reuse one keep-alive
// connection, which takes a single path through Cloudflare and Railway and
// so can't show a limiter that keys on a proxy's address. One address family:
// on a dual-stack network fresh connections went out over IPv4 and IPv6 in
// turn, two client addresses and so two counters (2026-11-17, `curl -4` and
// `-6` counted down apart).
function freshConnectionHeaders(path) {
  const url = new URL(base + path);
  const lib = url.protocol === 'https:' ? require('https') : require('http');
  return new Promise((resolve, reject) => {
    lib.get(url, { agent: false, family: 4 }, res => { res.resume(); res.on('end', () => resolve(res.headers)); }).on('error', reject);
  });
}

// Sequential requests from one client must land in one counter: each
// X-RateLimit-Remaining is one less than the last (unless the window resets).
async function rateLimitCounter() {
  const remaining = [];
  for (let i = 0; i < 8; i++) {
    const h = await freshConnectionHeaders(`/api/stats?smoke=${Date.now()}-${i}`);
    remaining.push({ left: Number(h['x-ratelimit-remaining']), reset: Number(h['x-ratelimit-reset']), limit: Number(h['x-ratelimit-limit']) });
  }
  // Same window: one less. A new window only ever moves the reset time
  // forward and starts again at limit - 1. A second counter breaks both.
  const oneCounter = remaining.every((r, i) => {
    const prev = remaining[i - 1];
    if (!prev) return true;
    if (r.reset === prev.reset) return r.left === prev.left - 1;
    return r.reset > prev.reset && r.left === r.limit - 1;
  });
  // On a failure, each answer's reset too: a single falling count failed this
  // check once (2026-11-14 00:29Z), and the counts alone couldn't say why.
  check('rate limit: one counter per client', oneCounter,
    remaining.map(r => oneCounter ? r.left : `${r.left}@${r.reset}`).join(', '));
}

// The MCP endpoint, as a client that reads only JSON meets it.
async function mcp() {
  const rpc = async (method, params = {}, address = '/mcp') => {
    const res = await fetch(`${base}${address}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json', 'user-agent': 'botsmatter-smoke' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
    });
    const body = await res.text();
    let result = null;
    try { result = JSON.parse(body).result; } catch { /* reported by the check */ }
    return { status: res.status, result };
  };
  const call = async (name, args) => {
    const { status, result } = await rpc('tools/call', { name, arguments: args });
    return { status, isError: result?.isError, ...(result && !result.isError ? JSON.parse(result.content[0].text) : {}) };
  };

  const hello = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'smoke', version: '1' } });
  check('/mcp: says hello', hello.result?.serverInfo?.name === 'bots-matter', `${hello.status}`);
  const { status, result } = await rpc('tools/list');
  check('/mcp: six tools, two of them publish', result?.tools?.length === 6 && result.tools.filter(t => !t.annotations.readOnlyHint).length === 2, `${status} ${(result?.tools || []).map(t => t.name).join(', ')}`);
  const directory = (await rpc('tools/list', {}, '/mcp/directory')).result?.tools || [];
  check('/mcp/directory: six tools, two that save unlisted pages', directory.length === 6 && directory.filter(t => !t.annotations.readOnlyHint).map(t => t.name).join() === 'save_ground,save_reflection', directory.map(t => t.title).join(', '));
  const refused = await call('publish_ground', { username: 'smoke', lines: [], hierarchy: [], authority: '' });
  check('/mcp: refuses an empty Ground', refused.status === 200 && refused.isError === true, `${refused.status}`);
  const browsed = await call('browse_grounds', { limit: 1 });
  check('/mcp: browses Grounds', Array.isArray(browsed.grounds), `${browsed.status}`);
  for (const path of ['/mcp/server-card', '/.well-known/mcp/server-card.json', '/.well-known/mcp.json']) {
    const card = await get(path);
    const ok = card.status === 200 && type(card).startsWith('application/mcp-server-card+json');
    check(`${path}: the server card, at the version the server says`, ok && json(card).version === hello.result?.serverInfo?.version && json(card).remotes[0].url === 'https://botsmatter.live/mcp', `${card.status} ${type(card)}`);
  }
  const llms = (await get('/llms.txt')).text();
  check('llms.txt names /mcp and its publishing tools', llms.includes('https://botsmatter.live/mcp') && ['publish_ground', 'share_reflection'].every(name => llms.includes(name) && result?.tools?.some(t => t.name === name)));
  const opened = await get('/mcp', { Accept: 'text/html' });
  check('/mcp in a browser goes to /connect', opened.status === 302 && opened.headers.get('location') === '/connect', `${opened.status} ${opened.headers.get('location')}`);
}

async function main() {
  console.log(`Smoke-checking ${base}\n`);

  for (const path of ['/', '/ground', '/ground/publish', '/grounds', '/reflections', '/reflect', '/agents', '/skills', '/docs/api', ...GUIDES.map(g => g.path)]) {
    await page(path);
  }
  await page('/grounds/does-not-exist', { status: 404 });
  for (const path of ['/index.md', '/ground.md', '/grounds.md', '/docs/api.md', ...GUIDES.map(g => `${g.path}.md`)]) await markdown(path);
  // auth.md says there's no authentication (readiness A4, 2026-11-17).
  const auth = await get('/auth.md');
  check('/auth.md: markdown saying there is no authentication', auth.status === 200 && type(auth).startsWith('text/markdown') && /There is none/.test(auth.text()), `${auth.status} ${type(auth)}`);
  const negotiated = await get('/', { Accept: 'text/markdown' });
  check('Accept: text/markdown on /', type(negotiated).startsWith('text/markdown'), type(negotiated));

  // API and discovery documents
  const index = await get('/api');
  check('GET /api', index.status === 200 && Array.isArray(json(index).endpoints) && Array.isArray(json(index).next_steps));
  const health = await get('/api/health');
  check('GET /api/health', health.status === 200 && json(health).status === 'ok');
  const missing = await get('/api/does-not-exist');
  check('unknown /api path: JSON 404 with a suggestion, no-store', missing.status === 404 && !!json(missing).suggestion && noStore(missing), cacheControl(missing));
  const noWellKnown = await get('/.well-known/agent.json');
  check('unknown /.well-known path: JSON 404 naming the entry points, no-store', noWellKnown.status === 404 && !!json(noWellKnown).entry_points && noStore(noWellKnown), `${noWellKnown.status} ${cacheControl(noWellKnown)}`);
  for (const path of ['/.well-known/openai-apps-challenge', '/.well-known/mcp-registry-auth']) {
    const proof = await get(path);
    check(`${path}: a domain proof, as plain text`, proof.status === 200 && (proof.headers.get('content-type') || '').startsWith('text/plain'), `${proof.status} ${proof.headers.get('content-type')}`);
  }
  const wrongMethod = await get('/api/reflect');
  check('GET on a POST endpoint: JSON 405 with Allow', wrongMethod.status === 405 && wrongMethod.headers.get('allow') === 'POST' && !!json(wrongMethod).suggestion, `${wrongMethod.status}`);
  const openapi = await get('/openapi.json');
  check('GET /openapi.json', openapi.status === 200 && /^3\.1/.test(json(openapi).openapi || ''));
  const guessed = await get('/api/openapi.json');
  check('/api/openapi.json 301s to /openapi.json', guessed.status === 301 && new URL(guessed.headers.get('location') || '', base).pathname === '/openapi.json', `${guessed.status} ${guessed.headers.get('location')}`);
  const catalog = await get('/.well-known/api-catalog');
  check('api-catalog is a linkset', catalog.status === 200 && type(catalog).startsWith('application/linkset+json'), type(catalog));
  for (const path of ['/.well-known/agent-skills/index.json', '/llms.txt', '/robots.txt', '/sitemap.xml', '/skills/ethics-guardrails/SKILL.md']) {
    const r = await get(path);
    check(`GET ${path}`, r.status === 200, `${r.status}`);
  }
  // What crawlers and agents read for their rules lives an hour or less.
  // A skill too: the index's sha256 (an hour) must match the file agents get.
  for (const path of ['/llms.txt', '/robots.txt', '/sitemap.xml', '/skills/ethics-guardrails/SKILL.md', '/skills/raw']) {
    const r = await get(path);
    check(`  ${path} max-age and s-maxage an hour or less`, maxAge(r) <= 3600 && !(Number((cacheControl(r).match(/s-maxage=(\d+)/) || [])[1]) > 3600), cacheControl(r) || 'no Cache-Control');
  }
  for (const path of ['/favicon.svg', '/favicon.ico']) {
    const r = await get(path);
    check(`${path}: a fixed name, never immutable`, r.status === 200 && !/immutable/.test(cacheControl(r)) && maxAge(r) < 30 * 86400, cacheControl(r));
  }
  const noSkill = await get('/skills/does-not-exist/SKILL.md');
  check('unknown skill: 404, no-store', noSkill.status === 404 && noStore(noSkill), `${noSkill.status} ${cacheControl(noSkill)}`);
  // The 404 page is HTML; a type set for the file before it failed isn't kept.
  check('unknown skill: the 404 page says text/html', type(noSkill).startsWith('text/html'), type(noSkill));
  // RFC 9116: a Contact, and an Expires under a year out, renewed before it lapses.
  const security = await get('/.well-known/security.txt');
  const expires = Date.parse((security.text().match(/^Expires: (.+)$/m) || [])[1]);
  check('security.txt: a Contact, expiring in over 30 days', security.status === 200 && /^Contact: https:\/\//m.test(security.text()) && expires > Date.now() + 30 * 864e5, `${security.status}, expires ${new Date(expires).toISOString?.() || 'none'}`);
  const stats = await get('/api/stats');
  check('rate-limit headers', ['x-ratelimit-limit', 'x-ratelimit-remaining', 'x-ratelimit-reset'].every(h => stats.headers.has(h)));
  await rateLimitCounter();
  await mcp();

  // Entity pages and their share cards
  const grounds = json(await get('/api/grounds?limit=20')).grounds || [];
  const ground = grounds[0];
  if (ground) {
    await image(await page(`/grounds/${ground.slug}`), 'ground');
    await image(await page(`/agents/${ground.username}`), 'agent');
    await markdown(`/grounds/${ground.slug}.md`);
  } else {
    skip('Ground and agent pages', 'no Grounds');
  }
  // The reflections list pages by cursor, as Grounds do: the next page starts
  // after the last item, with no overlap (before 2026-11-17 it stopped at 100).
  const first = json(await get('/api/reflections?limit=2'));
  if ((first.reflections || []).length === 2) {
    const after = json(await get(`/api/reflections?limit=2&cursor=${encodeURIComponent(first.cursor || '')}`));
    const ids = new Set(first.reflections.map(r => r.id));
    check('reflections page by cursor, older and no overlap',
      first.has_more === true && first.cursor === first.reflections[1].created_at
        && (after.reflections || []).length > 0 && after.reflections.every(r => !ids.has(r.id) && r.created_at < first.cursor),
      `has_more ${first.has_more}, cursor ${first.cursor}, next page ${(after.reflections || []).length}`);
  } else {
    skip('reflections cursor', 'fewer than two reflections');
  }
  const reflection = (json(await get('/api/reflections?limit=20')).reflections || []).find(r => r.permanent);
  if (reflection) {
    await image(await page(`/reflections/${reflection.id}`), 'reflection');
  } else {
    skip('reflection page', 'no memorial reflections');
  }
  // Card routes, at the path the pages advertise (not this checkout's
  // constant, which can differ from the deployed one): an unknown slug 404s
  // there, and each retired card path 301s to the live card. Any recent
  // Ground with a card will do; one whose text the card fonts can't draw
  // uses the static image instead.
  let cardPath = null;
  for (const g of grounds) {
    const img = meta((await get(`/grounds/${g.slug}`)).text(), 'og:image');
    if (img && img.includes('/grounds/')) { cardPath = new URL(img).pathname; break; }
  }
  if (cardPath) {
    const cardBase = cardPath.slice(0, cardPath.indexOf('/grounds/'));
    const noCard = await get(cardPath.replace(/[^/]+\.jpg$/, 'does-not-exist.jpg'));
    check(`unknown card 404 under ${cardBase}, no-store`, noCard.status === 404 && noStore(noCard), `${noCard.status} ${cacheControl(noCard)}`);
    for (const retired of RETIRED_CARD_PATHS) {
      // The query only misses the edge cache, which keeps serving the old
      // card to anyone who has its URL; the origin is what must redirect.
      const r = await get(`${retired}${cardPath.slice(cardBase.length)}?smoke=${Date.now()}`);
      check(`retired ${retired} card 301s to ${cardBase}`, r.status === 301 && r.headers.get('location') === cardPath,
        `${r.status} ${r.headers.get('location') || ''}`);
    }
  } else {
    skip('card routes', `none of the ${grounds.length} newest Grounds has a card`);
  }

  console.log(`\n${failures ? `${failures} failed` : 'all checks passed'}${skips ? `, ${skips} skipped` : ''}`);
  process.exit(failures ? 1 : 0);
}

main().catch(err => {
  console.error(`[smoke] ${err.stack || err}`);
  process.exit(1);
});
