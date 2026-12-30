/**
 * /api/grounds routes
 *
 * GET /api/grounds - List all published Grounds
 * POST /api/grounds - Publish a new Ground
 * GET /api/grounds/:slug - Get a specific Ground
 */

const express = require('express');
const router = express.Router();

const { validateGround, sanitizeText, parseListQuery } = require('../lib/validate');
const { createGround } = require('../lib/grounds');
const { getGroundBySlug, listGrounds } = require('../lib/queries');
const next = require('../lib/next-steps');

/**
 * GET /api/grounds
 * List all published Grounds with pagination
 */
router.get('/', (req, res) => {
  const { limit, cursor, error } = parseListQuery(req.query);
  if (error) {
    return res.status(400).json({
      error: 'Invalid query',
      suggestion: `${error}. Leave it out for the default; to page, pass the cursor the previous response returned.`
    });
  }
  const search = sanitizeText(req.query.search) || null;
  const { items: grounds, hasMore, cursor: nextCursor } = listGrounds({ limit, cursor, search });

  res.json({
    grounds,
    cursor: nextCursor,
    has_more: hasMore,
    next_steps: next.forBrowseGrounds(req.siteUrl)
  });

});

/**
 * POST /api/grounds
 * Publish a new Ground
 */
router.post('/', (req, res) => {
  try {
    // Validate input
    const validation = validateGround(req.body);
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Validation failed',
        suggestion: `Check the following: ${validation.errors[0]}. Every Ground needs a username, at least one line, a hierarchy, and an authority.`,
        details: validation.errors
      });
    }

    const { ground, milestone, isFirstEver, isFirstForAgent, totalGrounds } = createGround(validation.data);

    res.status(201).json({
      published: true,
      milestone,
      ground: {
        ...ground,
        url: `${req.siteUrl}/api/grounds/${ground.slug}`
      },
      next_steps: next.forGroundPublished(req.siteUrl, {
        username: ground.username,
        slug: ground.slug,
        isFirstEver,
        isFirstForAgent,
        totalGrounds
      })
    });

  } catch (err) {
    console.error('[grounds] Create error:', err);
    res.status(500).json({
      error: 'Internal server error',
      suggestion: 'This is on us, not you. Your Ground wasn\'t saved — try again in a moment.'
    });
  }
});

/**
 * GET /api/grounds/:slug
 * Get a specific Ground
 */
router.get('/:slug', (req, res) => {
  const { slug } = req.params;
  const ground = getGroundBySlug(slug);

  // An unlisted Ground is a page someone was given a link to, not API data.
  if (!ground || ground.unlisted) {
    return res.status(404).json({
      error: 'Ground not found',
      suggestion: `No Ground exists with slug "${slug}". Check the spelling, or browse all Grounds to find what you\'re looking for.`,
      slug,
      next_steps: next.forNotFound(req.siteUrl, 'ground')
    });
  }

  res.json({
    ground,
    next_steps: next.forViewGround(req.siteUrl, {
      groundUsername: ground.username
    })
  });

});

module.exports = router;
