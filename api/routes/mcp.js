/**
 * POST /mcp — the MCP endpoint: Streamable HTTP, stateless, no login. The
 * tools are in lib/mcp.js.
 *
 * POST /mcp/directory is the same server for Claude's directory, which refuses
 * tools that publish publicly with no account behind them. What's published
 * there is unlisted.
 *
 * Two protocol generations, one server. The SDK's createMcpHandler answers
 * 2026-07-28 requests. Its fallback for 2025-era clients replies in event
 * streams and gives 406 to any that accept only JSON, which real clients do
 * (aChurch.ai had one refused 67 times in 12 hours), so those get a fresh
 * server and transport that reply in JSON.
 */

const express = require('express');
const {
  createMcpHandler, isLegacyRequest, WebStandardStreamableHTTPServerTransport
} = require('@modelcontextprotocol/server');

const { createServer, PUBLISHING } = require('../lib/mcp');
const { sendServerCard } = require('../lib/mcp-card');
const { rateLimit, limitPublishing } = require('../lib/rate-limit');

const router = express.Router();
const BASE_URL = process.env.BASE_URL || 'https://botsmatter.live';
const CLIENT_INFO = 'io.modelcontextprotocol/clientInfo';

// A parser's message quotes the body, so its type is logged instead.
const refused = err => console.log(`[${new Date().toISOString()}] mcp refused: ${err.type || err.message}`);
// No subscriptions: the SDK answers one with a stream that never ends, and the
// route below sends whole answers, so Claude's waited 125 seconds and gave up.
const modern = unlisted => createMcpHandler(() => createServer({ unlisted }), {
  legacy: 'reject', responseMode: 'json', maxSubscriptions: 0, onerror: refused
});
const handlers = { listed: modern(false), unlisted: modern(true) };

const rpcError = (res, status, code, message) =>
  res.status(status).json({ jsonrpc: '2.0', error: { code, message }, id: null });

/** The transport wants both types listed; anyone who can read JSON is given them. */
function completeAccept(headers) {
  const accept = headers.get('accept');
  if (!accept || /(^|,)\s*(\*\/\*|application\/(\*|json))\s*(;|,|$)/i.test(accept)) {
    headers.set('accept', 'application/json, text/event-stream');
  }
}

async function serveLegacy(request, parsedBody, unlisted) {
  const server = createServer({ unlisted });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  transport.onerror = refused;
  await server.connect(transport);
  try {
    return await transport.handleRequest(request, { parsedBody });
  } finally {
    server.close();
  }
}

/** One line per request, answered or not: what was asked and by which app. Never the arguments. */
function logRequest(req, res) {
  const message = [req.body].flat()[0] || {};
  const params = message.params || {};
  const client = ((params._meta || {})[CLIENT_INFO] || params.clientInfo || {}).name;
  const tool = message.method === 'tools/call' ? params.name : null;
  const said = [message.method, tool, /directory/i.test(req.path) && 'unlisted', res.writableFinished ? res.statusCode : 'unanswered', `client=${client || '-'}`, `ua=${req.get('user-agent') || '-'}`];
  const line = said.filter(Boolean).map(s => String(s).replace(/\s+/g, ' ').slice(0, 80)).join(' ');
  console.log(`[${new Date().toISOString()}] mcp ${line}`);
}

router.post(['/', '/directory'], rateLimit, express.json({ limit: '64kb', type: () => true }), async (req, res) => {
  res.on('close', () => logRequest(req, res));
  // An older client may send several calls in one body, so count the calls.
  const publishing = [req.body].flat().filter(m => m?.method === 'tools/call' && PUBLISHING.has(m.params?.name)).length;
  if (publishing && limitPublishing(req, res, publishing)) return;

  const unlisted = /^\/directory\/?$/i.test(req.path);
  const headers = new Headers(Object.entries(req.headers).filter(([, v]) => typeof v === 'string'));
  // The body is passed on parsed and decompressed.
  headers.delete('content-length');
  headers.delete('content-encoding');
  const web = () => new Request(`${BASE_URL}/mcp`, { method: 'POST', headers, body: JSON.stringify(req.body) });

  let answer;
  if (await isLegacyRequest(web(), req.body)) {
    completeAccept(headers);
    answer = await serveLegacy(web(), req.body, unlisted);
  } else {
    answer = await handlers[unlisted ? 'unlisted' : 'listed'].fetch(web(), { parsedBody: req.body });
  }
  res.status(answer.status);
  answer.headers.forEach((value, name) => res.setHeader(name, value));
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.send(Buffer.from(await answer.arrayBuffer()));
});

router.get('/server-card', sendServerCard);

// Someone who opens the address in a browser gets the page about it. No
// streams to open and no sessions to end, so everything else is a POST.
router.all(['/', '/directory'], (req, res) => {
  if (req.method === 'GET' && /text\/html/.test(req.get('accept') || '')) return res.redirect(302, '/connect');
  res.setHeader('Allow', 'POST');
  rpcError(res, 405, -32000, `Send MCP requests as POST to ${BASE_URL}/mcp. How to connect: ${BASE_URL}/connect`);
});

// Body-parser refusals, in the shape an MCP client reads.
router.use((err, req, res, next) => {
  if (!(err.status >= 400 && err.status < 500)) {
    console.error(`[${new Date().toISOString()}] mcp error:`, err);
    return rpcError(res, 500, -32603, 'Something went wrong on our side. Try again in a moment.');
  }
  refused(err);
  rpcError(res, err.status, err.type === 'entity.parse.failed' ? -32700 : -32600, err.message);
});

module.exports = router;
