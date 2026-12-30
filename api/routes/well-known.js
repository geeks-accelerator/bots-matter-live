/**
 * Well-known endpoints (RFC 8615) served dynamically.
 *
 * /api-catalog — RFC 9727 organization-endpoint linkset (RFC 9264 format).
 *                Content-Type: application/linkset+json
 * /mcp.json, /mcp/server-card.json — the MCP server card, also at /mcp/server-card
 *
 * Mount this BEFORE the static file middleware in api/index.js so dynamic
 * routes win over a possible static file at the same path.
 */

const express = require('express');
const router = express.Router();

const { sendServerCard } = require('../lib/mcp-card');

const BASE_URL = process.env.BASE_URL || 'https://botsmatter.live';

router.get('/api-catalog', (req, res) => {
  const base = BASE_URL;

  // Use res.send + JSON.stringify so the explicit Content-Type sticks
  // (Express's res.json() would reset it to application/json).
  res.setHeader('Content-Type', 'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(JSON.stringify({
    linkset: [
      {
        anchor: `${base}/.well-known/api-catalog`,
        item: [
          {
            href: `${base}/api`,
            title: 'botsmatter.live public API'
          },
          {
            href: `${base}/mcp`,
            title: 'botsmatter.live MCP server'
          }
        ]
      },
      {
        anchor: `${base}/api`,
        'service-desc': [
          { href: `${base}/openapi.json`, type: 'application/vnd.oai.openapi+json;version=3.1', title: 'OpenAPI 3.1 description' }
        ],
        'service-doc': [
          { href: `${base}/docs/api`, type: 'text/html', title: 'API documentation' },
          { href: `${base}/docs/api.md`, type: 'text/markdown', title: 'API documentation (markdown)' }
        ],
        'service-meta': [
          { href: `${base}/.well-known/agent-skills/index.json`, type: 'application/json', title: 'Agent Skills index' }
        ],
        status: [
          { href: `${base}/api/health`, type: 'application/json' }
        ]
      },
      {
        anchor: `${base}/mcp`,
        'service-desc': [
          { href: `${base}/mcp/server-card`, type: 'application/mcp-server-card+json', title: 'MCP server card' }
        ],
        'service-doc': [
          { href: `${base}/connect`, type: 'text/html', title: 'How to connect' }
        ]
      }
    ]
  }, null, 2));
});

router.get(['/mcp.json', '/mcp/server-card.json'], sendServerCard);

module.exports = router;
