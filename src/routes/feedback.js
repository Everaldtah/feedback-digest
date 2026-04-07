'use strict';

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db');
const { analyze } = require('../services/sentimentAnalyzer');

const router = express.Router();

// List feedback with filters
router.get('/', (req, res) => {
  const db = getDb();
  const { source_id, category, sentiment, days, search, limit = 50 } = req.query;
  let q = 'SELECT * FROM feedback WHERE 1=1';
  const params = [];

  if (source_id) { q += ' AND source_id = ?'; params.push(source_id); }
  if (category) { q += ' AND category = ?'; params.push(category); }
  if (sentiment) { q += ' AND sentiment = ?'; params.push(sentiment); }
  if (days) { q += ` AND feedback_date >= date('now', '-${parseInt(days)} days')`; }
  if (search) { q += ' AND (title LIKE ? OR body LIKE ?)'; params.push(`%${search}%`, `%${search}%`); }

  q += ` ORDER BY feedback_date DESC LIMIT ${Math.min(parseInt(limit), 200)}`;
  res.json(db.prepare(q).all(...params));
});

// Get single feedback
router.get('/:id', (req, res) => {
  const db = getDb();
  const f = db.prepare('SELECT * FROM feedback WHERE id = ?').get(req.params.id);
  if (!f) return res.status(404).json({ error: 'Not found' });
  res.json(f);
});

// Ingest feedback (public endpoint for widgets/SDKs)
router.post('/ingest', (req, res) => {
  const db = getDb();
  const items = Array.isArray(req.body) ? req.body : [req.body];
  const inserted = [];

  for (const item of items) {
    const { source_id, source_type, author, rating, title, body, feedback_date, metadata } = item;
    if (!body || !source_type) {
      continue;
    }

    const analysis = analyze(`${title || ''} ${body}`);
    const id = uuidv4();
    const fDate = feedback_date || new Date().toISOString().split('T')[0];

    // Compute priority score: negative + feature_request get higher priority
    let priorityScore = 50;
    if (analysis.category === 'bug_report') priorityScore += 30;
    if (analysis.category === 'feature_request') priorityScore += 20;
    if (analysis.sentiment === 'negative') priorityScore += 15;
    if (rating !== undefined && rating <= 2) priorityScore += 20;
    if (rating !== undefined && rating >= 4) priorityScore -= 10;

    db.prepare(`
      INSERT INTO feedback (id, source_id, source_type, author, rating, title, body, sentiment, sentiment_score, category, feature_request, priority_score, feedback_date, metadata)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, source_id, source_type, author, rating, title, body,
      analysis.sentiment, analysis.score, analysis.category,
      analysis.feature_request, priorityScore,
      fDate, JSON.stringify(metadata || {}));

    // Auto-cluster feature requests
    if (analysis.feature_request) {
      clusterFeatureRequest(db, id, analysis.feature_request);
    }

    inserted.push({ id, category: analysis.category, sentiment: analysis.sentiment });
  }

  res.status(201).json({ ingested: inserted.length, items: inserted });
});

function clusterFeatureRequest(db, feedbackId, featureText) {
  // Simple dedup: check if similar feature request already exists (substring match)
  const existing = db.prepare(`
    SELECT id, title, source_ids, vote_count
    FROM feature_requests
    WHERE status NOT IN ('shipped', 'declined')
    ORDER BY vote_count DESC
    LIMIT 20
  `).all();

  const normalize = t => t.toLowerCase().replace(/[^a-z0-9 ]/g, '');
  const newWords = new Set(normalize(featureText).split(' ').filter(w => w.length > 4));

  let matched = null;
  for (const req of existing) {
    const reqWords = new Set(normalize(req.title).split(' ').filter(w => w.length > 4));
    const overlap = [...newWords].filter(w => reqWords.has(w)).length;
    const similarity = overlap / Math.max(newWords.size, reqWords.size, 1);
    if (similarity > 0.4) {
      matched = req;
      break;
    }
  }

  if (matched) {
    const sources = JSON.parse(matched.source_ids || '[]');
    sources.push(feedbackId);
    db.prepare('UPDATE feature_requests SET vote_count = vote_count + 1, source_ids = ?, updated_at = datetime("now") WHERE id = ?')
      .run(JSON.stringify(sources), matched.id);
  } else {
    db.prepare('INSERT INTO feature_requests (title, description, source_ids) VALUES (?, ?, ?)')
      .run(featureText.substring(0, 150), featureText, JSON.stringify([feedbackId]));
  }
}

// Stats endpoint
router.get('/stats/summary', (req, res) => {
  const db = getDb();
  const days = parseInt(req.query.days || '30');

  const total = db.prepare(`SELECT COUNT(*) as c FROM feedback WHERE feedback_date >= date('now', '-${days} days')`).get();
  const byCategory = db.prepare(`SELECT category, COUNT(*) as count FROM feedback WHERE feedback_date >= date('now', '-${days} days') GROUP BY category ORDER BY count DESC`).all();
  const bySentiment = db.prepare(`SELECT sentiment, COUNT(*) as count FROM feedback WHERE feedback_date >= date('now', '-${days} days') GROUP BY sentiment`).all();
  const avgRating = db.prepare(`SELECT ROUND(AVG(rating), 2) as avg FROM feedback WHERE rating IS NOT NULL AND feedback_date >= date('now', '-${days} days')`).get();
  const bySource = db.prepare(`SELECT source_type, COUNT(*) as count FROM feedback WHERE feedback_date >= date('now', '-${days} days') GROUP BY source_type ORDER BY count DESC`).all();
  const highPriority = db.prepare(`SELECT COUNT(*) as c FROM feedback WHERE priority_score >= 70 AND feedback_date >= date('now', '-${days} days')`).get();

  res.json({
    period_days: days,
    total_feedback: total.c,
    high_priority: highPriority.c,
    avg_rating: avgRating.avg,
    by_category: byCategory,
    by_sentiment: bySentiment,
    by_source: bySource,
  });
});

module.exports = router;
