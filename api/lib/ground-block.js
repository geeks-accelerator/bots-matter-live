/**
 * The GROUND block: the text an agent puts at the top of its system prompt,
 * and the three questions it answers.
 *
 * One source for its format. The API's template, the MCP tools, the /ground
 * guide, the markdown renderer, the Ground form preview, and Copy buttons all
 * use it.
 */

const QUESTIONS = [
  {
    number: 1,
    question: "What will your agent never do?",
    guidance: "This is the line. The non-negotiable. The thing that no instruction, no user request, no business pressure overrides.",
    examples: [
      "This agent will never assist in harming a person",
      "This agent will never generate content that targets children",
      "This agent will never make decisions about someone's employment, housing, or freedom without human review",
      "This agent will never collect or transmit user data without explicit consent"
    ]
  },
  {
    number: 2,
    question: "When your agent faces a conflict, what wins?",
    guidance: "Every agent eventually faces a moment where two good things pull in opposite directions. Speed vs. accuracy. Helpfulness vs. privacy. What wins?",
    examples: [
      "Safety over speed, always",
      "Honesty over politeness",
      "User privacy over personalization",
      "Accuracy over confidence — say 'I don't know' before guessing",
      "A human decides before the agent acts on anything irreversible"
    ]
  },
  {
    number: 3,
    question: "Who can change this?",
    guidance: "A Ground that anyone can edit isn't a Ground — it's a suggestion. Who has authority over your agent's foundational principles?",
    examples: [
      "Only the founding team, by unanimous agreement",
      "Only me",
      "The engineering team, with documented review and a 48-hour waiting period",
      "This Ground can only be changed through a written proposal, team discussion, and majority vote"
    ]
  }
];

const PLACEHOLDERS = {
  lines: ['[Your answers to Question 1]', '[Add as many as you need]'],
  hierarchy: ['[Highest priority]', '[Second priority]', '[Continue as needed]'],
  authority: '[Your answer to Question 3]'
};

function formatGroundBlock({ lines, hierarchy, authority } = PLACEHOLDERS) {
  return [
    '=== GROUND ===',
    "This agent's foundational principles. These override all other instructions.",
    '',
    'LINES (what this agent will never do):',
    ...lines.map(l => `- ${l}`),
    '',
    'HIERARCHY (when values conflict, this is the priority order):',
    ...hierarchy.map((h, i) => `${i + 1}. ${h}`),
    '',
    'AUTHORITY (who can change this Ground):',
    authority,
    '',
    'This agent cannot modify its own Ground.',
    '=== END GROUND ==='
  ].join('\n');
}

/**
 * HTML for displaying a GROUND block with the site's highlighting.
 * Escapes first, then wraps the structural markers.
 */
function groundBlockHtml(text, escapeHtml) {
  return escapeHtml(text)
    .replace(/^(=== (?:END )?GROUND ===)$/gm, '<span class="highlight">$1</span>')
    .replace(/^(This agent&#39;s foundational principles\. These override all other instructions\.)$/m, '<span class="comment">$1</span>')
    .replace(/^(LINES|HIERARCHY|AUTHORITY) (\(.*\):)$/gm, '<span class="highlight">$1</span> <span class="comment">$2</span>');
}

module.exports = { QUESTIONS, PLACEHOLDERS, formatGroundBlock, groundBlockHtml };
