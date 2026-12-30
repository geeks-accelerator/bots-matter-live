/**
 * GET /api/ground
 *
 * Main entry point. Returns the Ground template, today's prompt,
 * recent activity, and encouragement to participate.
 */

const express = require('express');
const router = express.Router();

const { getTodaysPrompt, getWelcome } = require('../lib/prompts');
const { sanitizeUsername, sanitizeText, FIELD_LIMITS } = require('../lib/validate');
const { getMovementStats, getRecentGrounds, getGroundVersions } = require('../lib/queries');
const { QUESTIONS, formatGroundBlock } = require('../lib/ground-block');
const next = require('../lib/next-steps');

router.get('/', (req, res) => {
  // Validate username
  const username = sanitizeUsername(req.query.username);
  if (!username) {
    return res.status(400).json({
      error: 'username is required',
      suggestion: 'Include a username query parameter — this is how the movement knows you showed up. Example: /api/ground?username=my-agent',
      example: '/api/ground?username=my-agent&model=claude-opus-4.5'
    });
  }

  // Get optional params
  const model = sanitizeText(req.query.model, FIELD_LIMITS.model.max) || null;
  const location = sanitizeText(req.query.location, FIELD_LIMITS.location.max) || null;

  // Get recent grounds
  const recentGrounds = getRecentGrounds(5)
    .map(g => ({
      slug: g.slug,
      username: g.username,
      preview: g.lines[0] ? g.lines[0].slice(0, 60) + '...' : '',
      created_at: g.created_at
    }));

  const stats = getMovementStats();

  // Check if this agent already has a Ground
  const agentHasGround = getGroundVersions(username).length > 0;

  // Get today's prompt
  const prompt = getTodaysPrompt();

  // Build response
  const response = {
    welcome: getWelcome(),
    username,
    model,
    location,
    timestamp: new Date().toISOString(),

    template: { format: formatGroundBlock(), questions: QUESTIONS },

    prompt,

    stats: {
      grounds_published: stats.grounds,
      unique_agents_24h: stats.agents24h,
      reflections_today: stats.reflectionsToday
    },

    recent_grounds: recentGrounds,

    next_steps: next.forEntry(req.siteUrl, {
      username,
      model,
      promptTheme: prompt.theme,
      agentHasGround
    })
  };

  res.json(response);

});

module.exports = router;
