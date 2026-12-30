#!/usr/bin/env node
/**
 * Build the ZIP that OpenAI's plugin directory takes (platform.openai.com/plugins)
 * from plugin/: the listing and test cases in chatgpt.json, and the skill.
 * The server's address comes from api/server.json.
 *
 *   npm run chatgpt:pack    writes dist/bots-matter-chatgpt.zip
 *
 * The limits checked here are the directory's own, from
 * https://developers.openai.com/plugins/deploy/submission. How to submit:
 * docs/guides/chatgpt-plugin.md.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const plugin = require('../plugin/chatgpt.json');
const registry = require('../api/server.json');
const { TOOL_NAMES } = require('../api/lib/mcp');
const out = path.join(root, 'dist/bots-matter-chatgpt.zip');

const { interface: listing, test_cases: cases } = plugin;
const problems = [];
const need = (ok, problem) => { if (!ok) problems.push(problem); };
const length = (name, value, max) => need(value && value.length <= max, `${name} must be 1 to ${max} characters (${(value || '').length})`);

length('description', plugin.description, 1024);
length('displayName', listing.displayName, 30);
length('shortDescription', listing.shortDescription, 30);
length('longDescription', listing.longDescription, 4000);
length('developerName', listing.developerName, 80);
for (const key of ['websiteURL', 'supportURL', 'privacyPolicyURL', 'termsOfServiceURL']) need(/^https:\/\//.test(listing[key]), `${key} must be an https URL`);
need(listing.defaultPrompt.length <= 3 && listing.defaultPrompt.every(p => p.length <= 128), 'at most 3 starter prompts of 128 characters');
need(cases.positive.length === 5 && cases.negative.length === 3, 'exactly 5 positive and 3 negative test cases');
for (const c of cases.positive) {
  need(['description', 'prompt', 'tools_triggered', 'expected_behavior'].every(k => c[k]), `"${c.description}" is missing a field`);
  for (const tool of c.tools_triggered.split(',')) need(TOOL_NAMES.includes(tool.trim()), `"${c.description}" names ${tool}, which isn't one of our tools`);
}
need(!/\b(free|pricing|price|paid|\$\d)/i.test(plugin.description + listing.shortDescription + listing.longDescription), 'the descriptions may not mention pricing');
if (problems.length) {
  console.error(`Not packed:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}

const files = {
  'plugin.json': {
    $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
    name: plugin.name,
    version: plugin.version,
    description: plugin.description,
    author: { name: listing.developerName, url: 'https://geeksinthewoods.com' },
    homepage: registry.websiteUrl,
    repository: registry.repository.url,
    license: 'MIT-0',
    keywords: plugin.keywords,
    extensions: { 'com.openai': { interface: { ...listing, logo: './assets/logo.svg' }, review: { test_cases: cases, commerce: false } } }
  },
  'mcp.json': {
    $schema: 'https://agent-plugins.org/schemas/1.0.0/mcp.schema.json',
    mcpServers: { [plugin.name]: { type: 'streamable-http', url: registry.remotes[0].url, extensions: { 'com.openai': { auth: { type: 'none' } } } } }
  }
};

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chatgpt-plugin-'));
for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), JSON.stringify(body, null, 2) + '\n');
fs.cpSync(path.join(root, 'plugin/skills'), path.join(dir, 'skills'), { recursive: true });
fs.mkdirSync(path.join(dir, 'assets'));
fs.copyFileSync(path.join(root, 'public/favicon.svg'), path.join(dir, 'assets/logo.svg'));
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.rmSync(out, { force: true });
execFileSync('zip', ['-qrX', out, '.', '-x', '*/.*'], { cwd: dir });
fs.rmSync(dir, { recursive: true });
console.log(`Wrote dist/${path.basename(out)}: ${plugin.name} ${plugin.version}, ${registry.remotes[0].url}`);
