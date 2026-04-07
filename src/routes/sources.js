'use strict';

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db');

const router = express.Router();

router.get('/', (req, res) => {
  const db = getDb();
  const sources = db.prepare(`
    SELECT s.*, COUNT(f.id) as feedback_count
    FROM sources s
    LEFT JOIN feedback f ON f.source_id = s.id
    GROUP BY s.id ORDER BY s.name
  `).all();
  res.json(sources);
});

router.post('/', (req, res) => {
  const { name, type, config } = req.body;
  if (!name || !type) return res.status(400).json({ error: 'name and type required' });
  const db = getDb();
  const id = uuidv4();
  db.prepare('INSERT INTO sources (id, name, type, config) VALUES (?, ?, ?, ?)').run(
    id, name, type, JSON.stringify(config || {})
  );
  res.status(201).json(db.prepare('SELECT * FROM sources WHERE id = ?').get(id));
});

router.delete('/:id', (req, res) => {
  const db = getDb();
  db.prepare('UPDATE sources SET active=0 WHERE id=?').run(req.params.id);
  res.json({ disabled: true });
});

module.exports = router;
