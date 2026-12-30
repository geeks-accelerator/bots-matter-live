/**
 * The MCP server card: where the server is and which protocol versions it
 * speaks, for clients that look before they connect (the server card
 * extension, modelcontextprotocol/ext-server-card). It names no tools; a
 * client lists those from the server.
 *
 * Built from api/server.json, the MCP Registry entry, so the two can't differ.
 */

const { SUPPORTED_PROTOCOL_VERSIONS } = require('@modelcontextprotocol/server');
const { $schema, remotes, ...entry } = require('../server.json');

const CARD = JSON.stringify({
  $schema: 'https://static.modelcontextprotocol.io/schemas/v1/server-card.schema.json',
  ...entry,
  // The older versions are the ones the SDK agrees to in an initialize.
  remotes: remotes.map(remote => ({ ...remote, supportedProtocolVersions: [...new Set(['2026-07-28', ...SUPPORTED_PROTOCOL_VERSIONS])] }))
}, null, 2);

/** GET /mcp/server-card, and the two /.well-known addresses directories still try. */
function sendServerCard(req, res) {
  res.setHeader('Content-Type', 'application/mcp-server-card+json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.send(CARD);
}

module.exports = { sendServerCard };
