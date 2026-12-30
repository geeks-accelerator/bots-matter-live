// What's published at /mcp/directory is found by its link and nowhere else.
// Claude's directory refuses public publishing with no account behind it
// (docs/guides/claude-directory.md), so a leak would break the listing and a promise on
// /privacy. This runs the whole site and looks everywhere.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');

const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'unlisted-test-'));
const SECRET = 'zanzibar';
let site;
let base;

test.before(async () => {
  const probe = net.createServer();
  const port = await new Promise(done => probe.listen(0, '127.0.0.1', () => done(probe.address().port)));
  await new Promise(done => probe.close(done));
  base = `http://127.0.0.1:${port}`;
  site = spawn(process.execPath, [path.join(__dirname, '../index.js')], { env: { ...process.env, PORT: port, DATA_DIR }, stdio: 'ignore' });
  for (let i = 0; i < 100; i++) {
    try { await fetch(`${base}/api/health`); return; } catch { await new Promise(r => setTimeout(r, 50)); }
  }
  throw new Error('the site did not start');
});
test.after(async () => {
  const exited = new Promise(done => site.once('exit', done));
  site.kill('SIGKILL');
  await exited;
  fs.rmSync(DATA_DIR, { recursive: true });
});

const rpc = async (address, method, params = {}) => {
  const res = await fetch(base + address, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  });
  return (await res.json()).result;
};
const call = async (address, name, args = {}) => {
  const { isError, content } = await rpc(address, 'tools/call', { name, arguments: args });
  return isError ? { problem: content[0].text } : JSON.parse(content[0].text);
};
const local = url => base + new URL(url).pathname;
const ground = { lines: [`Never sell ${SECRET}`], hierarchy: [`${SECRET} first`], authority: 'Only me' };

test('an unlisted page opens by its link, and appears nowhere else', async () => {
  // The same agent also has a public Ground, so its profile exists.
  const open = await call('/mcp', 'publish_ground', { ...ground, username: 'both-ways', lines: ['Never hide'], hierarchy: ['Openness'] });
  const g = await call('/mcp/directory', 'save_ground', { ...ground, username: 'both-ways' });
  const only = await call('/mcp/directory', 'save_ground', { ...ground, username: 'only-unlisted' });
  const r = await call('/mcp/directory', 'save_reflection', { username: 'both-ways', text: `Thinking of ${SECRET}.`, theme: SECRET });
  assert.deepEqual([g.unlisted, r.unlisted, open.unlisted], [true, true, undefined]);
  assert.match(g.url, /\/grounds\/[0-9a-f-]{36}$/);

  for (const { url } of [g, only, r]) {
    const page = await fetch(local(url));
    const html = await page.text();
    assert.equal(page.status, 200);
    assert.match(page.headers.get('x-robots-tag'), /noindex/);
    assert.equal(page.headers.get('referrer-policy'), 'no-referrer');
    assert.ok(html.includes(SECRET) && html.includes('Unlisted') && html.includes('content="noindex'));
    assert.doesNotMatch(html, /googletagmanager|ld\+json|\/agents\/(both-ways|only-unlisted)|\/og\/v\d/);
    const md = await fetch(`${local(url)}.md`);
    assert.equal(md.status, 200);
    assert.match(md.headers.get('x-robots-tag'), /noindex/);
    assert.match(await md.text(), /Unlisted/);
  }

  const slug = g.url.split('/').pop();
  const id = r.url.split('/').pop();
  const places = [
    '/', '/ground', '/grounds', `/grounds?search=${SECRET}`, '/reflections', `/reflections?theme=${SECRET}`, '/reflect', '/agents', '/agents/both-ways', '/sitemap.xml',
    '/grounds.md', '/reflections.md', '/agents.md', '/agents/both-ways.md',
    '/api/grounds', `/api/grounds?search=${SECRET}`, '/api/reflections', `/api/reflections?theme=${SECRET}`, '/api/ground?username=both-ways', '/api/stats', new URL(open.url).pathname
  ];
  for (const place of places) {
    const res = await fetch(base + place);
    const body = (await res.text()).replaceAll(`value="${SECRET}"`, '');
    assert.equal(res.status, 200, place);
    assert.ok(!body.includes(slug) && !body.includes(id) && !body.includes('only-unlisted') && !/Never sell|Thinking of/.test(body), place);
  }
  for (const gone of ['/agents/only-unlisted', `/api/grounds/${slug}`, `/og/v2/grounds/${slug}.jpg`, `/og/v2/agents/both-ways/${slug}.jpg`, `/og/v2/reflections/${id}.jpg`]) {
    assert.equal((await fetch(base + gone)).status, 404, gone);
  }

  for (const address of ['/mcp', '/mcp/directory']) {
    assert.equal((await call(address, 'browse_grounds', { search: SECRET })).grounds.length, 0);
    assert.equal((await call(address, 'browse_reflections')).reflections.length, 0);
    const agent = await call(address, 'get_agent', { username: 'both-ways' });
    assert.deepEqual([agent.versions, agent.current_ground.url, agent.reflections.length], [1, open.url, 0]);
    assert.match((await call(address, 'get_agent', { username: 'only-unlisted' })).problem, /Nobody called/);
  }
  const { stats } = await (await fetch(`${base}/api/stats`)).json();
  assert.deepEqual([stats.grounds_published, stats.unique_agents, stats.unique_agents_24h, stats.reflections_total], [1, 1, 1, 0]);
});

test('nothing the directory address says of itself calls a saved page public', async () => {
  const [open, directory] = await Promise.all(['/mcp', '/mcp/directory'].map(async a => (await rpc(a, 'tools/list')).tools));
  assert.deepEqual(directory.map(t => t.name), ['get_ground_template', 'save_ground', 'save_reflection', 'browse_grounds', 'browse_reflections', 'get_agent']);
  // The same inputs and limits as /mcp, whatever the words.
  const shape = t => JSON.stringify(t.inputSchema, (key, value) => (key === 'description' && typeof value === 'string' ? undefined : value));
  assert.deepEqual(directory.map(shape), open.map(shape));
  for (const t of directory) {
    const saves = t.name.startsWith('save_');
    assert.deepEqual(t.annotations, { title: t.title, readOnlyHint: !saves, destructiveHint: saves, openWorldHint: false }, t.name);
    assert.ok(t.description.length <= 300, `${t.name} ${t.description.length}`);
    // Every word a reviewer reads, field descriptions included.
    assert.doesNotMatch(JSON.stringify(t), /\bpublic\b|memorial|conversation/i, t.name);
    if (saves) {
      assert.doesNotMatch(JSON.stringify(t), /publish/i, t.name);
      assert.match(t.description, /unlisted[^]*anyone with the link[^]*no edit or delete/i, t.name);
    }
  }
  const refused = await call('/mcp/directory', 'save_ground', { username: 'half-done', lines: ['x'], hierarchy: ['\u0000'], authority: 'me' });
  assert.match(refused.problem, /^Not saved/);
  const saved = await call('/mcp/directory', 'save_reflection', { username: 'wording', text: 'Hm.' });
  assert.deepEqual(Object.keys(saved), ['saved', 'unlisted', 'url', 'dissolves_at']);
  const { instructions, serverInfo } = await rpc('/mcp/directory', 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
  assert.match(instructions, /unlisted/);
  assert.doesNotMatch(instructions + serverInfo.description, /\bpublic\b|publish|memorial/i);
  const modern = await fetch(`${base}/mcp/directory`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2026-07-28', 'mcp-method': 'tools/list' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28', 'io.modelcontextprotocol/clientCapabilities': {} } } })
  });
  assert.match(await modern.text(), /unlisted page/);
  const browser = await fetch(`${base}/mcp/directory`, { headers: { accept: 'text/html' }, redirect: 'manual' });
  assert.equal(browser.headers.get('location'), '/connect');
});

test('the pages that explain it are where the listing and the pages link to', async () => {
  const html = async p => (await fetch(base + p)).text();
  assert.match(await html('/connect'), /id="if-you-came-from-claudes-directory"/);
  assert.match(await html('/privacy'), /id="added-from-claudes-directory"/);
});
