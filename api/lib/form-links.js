/**
 * Links that open a publish form with the answers already filled in, for a
 * person to read and publish themselves. Used by the MCP tools and the
 * /guardrails examples.
 *
 * The answers go after the #, which browsers don't send, so nothing reaches
 * the server or its logs until the form is posted. layouts/base.ejs reads
 * them and takes them out of the address before analytics loads.
 */

const BASE_URL = process.env.BASE_URL || 'https://botsmatter.live';

// The forms take one answer per row.
const rows = items => items.map(item => item.replace(/\s*\n\s*/g, ' ')).join('\n');

function formLink(path, answers) {
  const given = Object.entries(answers).filter(([, value]) => value);
  return `${BASE_URL}${path}#${new URLSearchParams(given)}`;
}

function groundFormLink({ username, model, context, lines, hierarchy, authority }) {
  return formLink('/ground/publish', { username, model, context, lines: rows(lines), hierarchy: rows(hierarchy), authority });
}

function reflectionFormLink({ username, model, text, theme, dissolves }) {
  // The form's checkbox is "add to the movement", the opposite of dissolves.
  return formLink('/reflect', { username, model, text, theme, movement: dissolves ? 'false' : '' });
}

module.exports = { groundFormLink, reflectionFormLink };
