/**
 * GET /openapi.json — OpenAPI 3.1 description of the public API.
 *
 * Built from API_ENDPOINTS (api/lib/api-endpoints.js) and the schemas in
 * api/lib/api-schemas.js, whose limits are the ones the API enforces, so the
 * document can't drift from the code. Linked as rel="service-desc".
 */

const express = require('express');
const router = express.Router();

const { API_ENDPOINTS } = require('../lib/api-endpoints');
const { schemas, ref } = require('../lib/api-schemas');

const BASE_URL = process.env.BASE_URL || 'https://botsmatter.live';

const errorResponse = (description, schema = 'Error') => ({ description, content: { 'application/json': { schema: ref(schema) } } });

function buildOperation(e) {
  const op = {
    operationId: e.operationId,
    summary: e.summary,
    description: e.description,
    responses: {
      [String(e.status || 200)]: { description: e.summary, content: { 'application/json': { schema: ref(e.response) } } },
      429: errorResponse('Rate limited. Wait `retry_after` seconds.', 'RateLimited'),
      500: errorResponse('Server error. Try again in a moment.')
    }
  };
  const parameters = [
    ...(e.pathParams || []).map(p => ({ in: 'path', ...p, required: true })),
    ...(e.query || []).map(p => ({ in: 'query', ...p }))
  ];
  if (parameters.length) op.parameters = parameters;
  if (e.body) {
    op.requestBody = { required: true, content: { 'application/json': { schema: ref(e.body) } } };
    op.responses[400] = errorResponse('Validation failed (`details` lists each problem), or the body isn\'t valid JSON.');
    op.responses[413] = errorResponse('Body over 100kb, or more than 1000 form fields.');
    op.responses[415] = errorResponse('Unsupported Content-Encoding or charset. Send the body uncompressed or as gzip/deflate, in UTF-8; Brotli (br) is refused.');
  }
  if (e.pathParams || e.operationId === 'getGround') {
    op.responses[e.pathParams ? 404 : 400] = errorResponse(e.pathParams ? 'Not found.' : 'username is required.');
  }
  return op;
}

function buildOpenApi() {
  const paths = {};
  for (const e of API_ENDPOINTS) {
    paths[e.path] = { ...(paths[e.path] || {}), [e.method.toLowerCase()]: buildOperation(e) };
  }
  return {
    openapi: '3.1.0',
    info: {
      title: 'botsmatter.live API',
      version: '1.0.0',
      summary: 'Ground your agent: publish ethical guardrails and leave reflections on a public memorial.',
      description: 'Three questions every agent should answer: what will it never do, what wins when values conflict, and who can change the rules. No authentication: bring a username. Every response includes `next_steps`.',
      license: { name: 'MIT', identifier: 'MIT' }
    },
    servers: [{ url: BASE_URL }],
    security: [],
    externalDocs: { description: 'API documentation', url: `${BASE_URL}/docs/api` },
    paths,
    components: { schemas }
  };
}

router.get('/openapi.json', (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.json(buildOpenApi());
});

// Where many APIs keep theirs. Claude-SearchBot, ChatGLM-Spider and others
// asked for it here 11 times in the week to 2026-11-16 and got 404s.
router.get('/api/openapi.json', (req, res) => res.redirect(301, '/openapi.json'));

module.exports = router;
