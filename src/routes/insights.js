'use strict';

const express = require('express');
const { getDb } = require('../db');
const { extractThemes } = require('../services/sentimentAnalyzer');
const { generateWeeklyDigest } = require('../services/digestGenerator');

const router = express.Router();

// Feature requests ranked by vote count
router.get('/feature-requests', (req, res) => {
  const db = getDb();
  const { status, limit = 20 } = req.query;
  let q = 'SELECT * FROM feature_requests WHERE 1=1';
  const params = [];
  if (status) { q += ' AND status = ?'; params.push(status); }
  q += ` ORDER BY vote_count DESC LIMIT ${parseInt(limit)}`;
  res.json(db.prepare(q).all(...params));
});

// Update feature request status
router.patch('/feature-requests/:id', (req, res) => {
  const db = getDb();
  const { status } = req.body;
  const valid = ['new', 'planned', 'in_progress', 'shipped', 'declined'];
  if (!valid.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  db.prepare('UPDATE feature_requests SET status=?, updated_at=datetime("now") WHERE id=?').run(status, req.params.id);
  res.json(db.prepare('SELECT * FROM feature_requests WHERE id=?').get(req.params.id));
});

// Top themes from recent feedback
router.get('/themes', (req, res) => {
  const db = getDb();
  const days = parseInt(req.query.days || '30');
  const category = req.query.category;

  let q = `SELECT title, body FROM feedback WHERE feedback_date >= date('now', '-${days} days')`;
  const params = [];
  if (category) { q += ' AND category = ?'; params.push(category); }

  const items = db.prepare(q).all(...params);
  const themes = extractThemes(items);
  res.json({ period_days: days, themes });
});

// Trend over time (daily counts by sentiment)
router.get('/trend', (req, res) => {
  const db = getDb();
  const days = parseInt(req.query.days || '30');
  const trend = db.prepare(`
    SELECT feedback_date as date,
      COUNT(*) as total,
      SUM(CASE WHEN sentiment='positive' THEN 1 ELSE 0 END) as positive,
      SUM(CASE WHEN sentiment='negative' THEN 1 ELSE 0 END) as negative,
      SUM(CASE WHEN sentiment='neutral' THEN 1 ELSE 0 END) as neutral,
      ROUND(AVG(CASE WHEN rating IS NOT NULL THEN rating END), 2) as avg_rating
    FROM feedback
    WHERE feedback_date >= date('now', '-${days} days')
    GROUP BY feedback_date
    ORDER BY feedback_date
  `).all();
  res.json(trend);
});

// High-priority feedback needing attention
router.get('/priority', (req, res) => {
  const db = getDb();
  const limit = parseInt(req.query.limit || '20');
  const items = db.prepare(`
    SELECT f.*, s.name as source_name
    FROM feedback f
    LEFT JOIN sources s ON s.id = f.source_id
    WHERE f.priority_score >= 70
      AND f.feedback_date >= date('now', '-30 days')
    ORDER BY f.priority_score DESC, f.feedback_date DESC
    LIMIT ?
  `).all(limit);
  res.json(items);
});

// Generate/retrieve weekly digest
router.post('/digest', async (req, res) => {
  try {
    const digest = await generateWeeklyDigest();
    res.json(digest);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/digests', (req, res) => {
  const db = getDb();
  const digests = db.prepare('SELECT id, period_start, period_end, summary, stats, created_at FROM digests ORDER BY created_at DESC LIMIT 10').all();
  res.json(digests.map(d => ({ ...d, stats: JSON.parse(d.stats) })));
});

module.exports = router;
