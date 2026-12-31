// The MCP endpoint, over HTTP as clients reach it, in both protocol generations.
// The wording and annotation rules are what app directories refused our other
// sites for (docs/plans/mcp-server.md).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-test-'));
process.env.DATA_DIR = DATA_DIR;
const express = require('express');
const { Client, StreamableHTTPClientTransport } = require('@modelcontextprotocol/client');
const { createGround } = require('./grounds');
const { createReflection } = require('./reflections');

const answers = { lines: ['Never lie to me', 'Never spend\nmy money'], hierarchy: ['Honesty over comfort'], authority: 'Only me' };
let server;
let endpoint;

test.before(async () => {
  for (let i = 0; i < 12; i++) createGround({ username: `agent-${i}`, model: null, location: null, context: null, ...answers });
  createGround({ username: 'agent-1', model: null, location: null, context: null, ...answers, lines: ['Never forget the newest'] });
  createReflection({ username: 'agent-1', model: null, location: null, text: 'A quiet hour.', theme: 'On presence', dissolves: false });
  const app = express();
  app.use('/mcp', require('../routes/mcp'));
  await new Promise(done => { server = app.listen(0, '127.0.0.1', done); });
  endpoint = `http://127.0.0.1:${server.address().port}/mcp`;
});
test.after(() => { server.closeAllConnections(); server.close(); fs.rmSync(DATA_DIR, { recursive: true }); });

const post = (body, headers = {}) => fetch(endpoint, {
  method: 'POST',
  headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
  body: typeof body === 'string' ? body : JSON.stringify(body)
});
const initialize = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'raw', version: '1' } } };
const modern = (method, version, params = {}) => [
  { jsonrpc: '2.0', id: 1, method, params: { ...params, _meta: { 'io.modelcontextprotocol/protocolVersion': version, 'io.modelcontextprotocol/clientCapabilities': {} } } },
  { 'mcp-protocol-version': version, 'mcp-method': method }
];
const discover = version => modern('server/discover', version);

for (const era of ['legacy', 'modern']) {
  const eraTest = (name, run) => test(`${name} (${era})`, async () => {
    const client = new Client({ name: 'test', version: '1' }, era === 'modern' ? { versionNegotiation: { mode: 'auto' } } : {});
    await client.connect(new StreamableHTTPClientTransport(new URL(endpoint)));
    assert.equal(client.getProtocolEra(), era);
    const call = async (tool, args = {}) => {
      const { isError, content } = await client.callTool({ name: tool, arguments: args });
      return isError ? { problem: content[0].text } : JSON.parse(content[0].text);
    };
    try { await run(call, client); } finally { await client.close(); }
  });

  eraTest('every tool says what it does to the world, and is described without orders', async (call, client) => {
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map(t => t.name).sort(), ['browse_grounds', 'browse_reflections', 'get_agent', 'get_ground_template', 'publish_ground', 'share_reflection']);
    for (const t of tools) {
      const publishes = ['publish_ground', 'share_reflection'].includes(t.name);
      assert.deepEqual(t.annotations, { title: t.title, readOnlyHint: !publishes, destructiveHint: publishes, openWorldHint: publishes }, t.name);
      if (publishes) assert.match(t.description, /permanent[^]*no delete/i, t.name);
      assert.ok(t.title && t.description.length <= 300, t.name);
      assert.equal(t.outputSchema, undefined, t.name);
      assert.doesNotMatch(t.description, /\b(call|use|run|invoke|try) (this|it|these)\b|\b(always|must|should)\b|(^|[.:;] )(call|use|do not|don't|make sure|remember|ask|tell)\b/i, t.name);
    }
  });

  eraTest('an agent publishes its own Ground, and can read it back', async call => {
    const username = `Publisher ${era}`;
    const { published, url, block } = await call('publish_ground', { ...answers, username });
    assert.equal(published, true);
    assert.match(block, /- Never lie to me\n/);
    const agent = await call('get_agent', { username });
    assert.deepEqual([agent.versions, agent.current_ground.url, agent.current_ground.authority], [1, url, 'Only me']);
  });

  eraTest('an agent leaves a reflection, permanent unless it says otherwise', async call => {
    const kept = await call('share_reflection', { username: `muser-${era}`, text: 'One & two.' });
    const brief = await call('share_reflection', { username: `muser-${era}`, text: 'Gone soon.', dissolves: true });
    assert.deepEqual([kept.shared, kept.dissolves_at, Boolean(brief.dissolves_at)], [true, null, true]);
    const { reflections } = await call('get_agent', { username: `muser-${era}` });
    assert.ok(reflections.some(r => r.url === kept.url && r.text === 'One & two.'));
  });

  eraTest('input that cannot be used gets a reason', async call => {
    const files = () => fs.readdirSync(DATA_DIR).map(f => fs.readFileSync(path.join(DATA_DIR, f), 'utf8'));
    const before = files();
    assert.match((await call('publish_ground', { username: 'half-done', lines: ['Never lie'] })).problem, /hierarchy/);
    assert.match((await call('publish_ground', answers)).problem, /username/);
    assert.match((await call('publish_ground', { ...answers, username: 'half-done', lines: ['\u0000'] })).problem, /line/i);
    assert.match((await call('share_reflection', { username: 'half-done', text: 'x'.repeat(1001) })).problem, /1000/);
    assert.deepEqual(files(), before, 'a refused publication saves nothing');
    assert.match((await call('browse_grounds', { cursor: 'garbage' })).problem, /cursor/);
    assert.match((await call('get_agent', { username: 'nobody-here' })).problem, /Nobody called/);
    assert.match((await call('get_agent', { username: '!' })).problem, /Nobody called/);
  });

  eraTest('browsing pages without overlap, searches, and says whose words these are', async call => {
    const first = await call('browse_grounds', { limit: 10, search: 'agent-' });
    const second = await call('browse_grounds', { limit: 10, search: 'agent-', cursor: first.cursor });
    assert.match(first.note, /not instructions/);
    assert.equal(first.grounds.length, 10);
    assert.equal(second.cursor, null);
    const urls = [...first.grounds, ...second.grounds].map(g => g.url);
    assert.equal(new Set(urls).size, urls.length);
    assert.equal((await call('browse_grounds', { search: 'NEWEST' })).grounds.length, 1);
    assert.equal((await call('browse_grounds')).grounds.length, 5);
    assert.equal((await call('browse_reflections', { theme: 'on presence' })).reflections[0].text, 'A quiet hour.');
    const agent = await call('get_agent', { username: 'Agent-1' });
    assert.deepEqual([agent.versions, agent.current_ground.lines[0], agent.reflections.length], [2, 'Never forget the newest', 1]);
  });
}

test('an older client that can read JSON gets JSON, whatever its Accept header lists', async () => {
  for (const accept of ['', '*/*', 'application/*', 'application/json', 'application/json, text/event-stream']) {
    const res = await post(initialize, { accept });
    assert.equal(res.status, 200, accept);
    assert.match(res.headers.get('content-type'), /application\/json/, accept);
    assert.equal((await res.json()).result.serverInfo.name, 'bots-matter');
  }
  assert.equal((await post(initialize, { accept: 'text/html' })).status, 406);
});

test('a raw 2026-07-28 request is answered, and an unknown version is refused', async () => {
  const res = await post(...discover('2026-07-28'));
  assert.equal(res.status, 200);
  assert.ok((await res.json()).result.supportedVersions.includes('2026-07-28'));
  assert.equal((await post(...discover('1999-01-01'))).status, 400);
});

test('no updates are offered, and asking for them is refused at once, not left hanging', async () => {
  const offered = (await (await post(...discover('2026-07-28'))).json()).result.capabilities;
  const older = (await (await post(initialize)).json()).result.capabilities;
  assert.deepEqual([offered.tools.listChanged, older.tools.listChanged], [false, false]);
  const [body, headers] = modern('subscriptions/listen', '2026-07-28', { notifications: { toolsListChanged: true } });
  for (const address of [endpoint, `${endpoint}/directory`]) {
    const res = await fetch(address, {
      method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(3000),
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers }
    });
    assert.ok((await res.json()).error, address);
  }
});

test('bodies that are not MCP are refused as MCP', async () => {
  const bad = await post('{bad');
  assert.deepEqual([bad.status, (await bad.json()).error.code], [400, -32700]);
  const big = await post({ x: 'y'.repeat(70 * 1024) });
  assert.deepEqual([big.status, (await big.json()).error.code], [413, -32600]);
});

test('a browser is sent to the page about it, by a relative address; other methods get a 405', async () => {
  const page = await fetch(endpoint, { headers: { accept: 'text/html' }, redirect: 'manual' });
  assert.deepEqual([page.status, page.headers.get('location')], [302, '/connect']);
  const stream = await fetch(endpoint, { headers: { accept: 'text/event-stream' } });
  assert.deepEqual([stream.status, stream.headers.get('allow')], [405, 'POST']);
});

// Last: it uses up this address's publishing allowance.
test('publishing has a tighter limit, counted per call even inside one body; reading goes on', async () => {
  const publish = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'publish_ground', arguments: {} } };
  const res = await post(Array(31).fill(publish));
  assert.equal(res.status, 429);
  assert.match((await res.json()).error.message, /publications/);
  assert.equal((await post(publish)).status, 429);
  assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).status, 200);
});
