/**
 * A link that opens /ground/publish with a Ground already filled in, for the
 * /guardrails examples.
 *
 * The answers go after the #, which browsers don't send, so nothing reaches
 * the server or its logs until the form is posted. layouts/base.ejs reads
 * them and takes them out of the address before analytics loads. Some apps
 * drop that part of a link, so only use this on our own pages.
 */

// The form takes one answer per row.
const rows = items => items.map(item => item.replace(/\s*\n\s*/g, ' ')).join('\n');

function groundFormLink({ lines, hierarchy, authority }) {
  return `/ground/publish#${new URLSearchParams({ lines: rows(lines), hierarchy: rows(hierarchy), authority })}`;
}

module.exports = { groundFormLink };
