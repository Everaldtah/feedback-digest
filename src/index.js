'use strict';

require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const { initDb } = require('./db');
const feedbackRoutes = require('./routes/feedback');
const sourceRoutes = require('./routes/sources');
const insightRoutes = require('./routes/insights');
const { generateWeeklyDigest } = require('./services/digestGenerator');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Auth middleware
app.use((req, res, next) => {
  const open = ['/health', '/', '/feedback/ingest'];
  if (open.some(p => req.path.startsWith(p))) return next();
  const key = req.headers['x-api-key'];
  if (!key || key !== process.env.API_SECRET) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
});

app.get('/', (req, res) => res.json({ service: 'feedback-digest', version: '1.0.0' }));
app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.use('/feedback', feedbackRoutes);
app.use('/sources', sourceRoutes);
app.use('/insights', insightRoutes);

// Weekly digest generation — every Monday 8am
cron.schedule('0 8 * * 1', () => {
  console.log('[cron] Generating weekly digest...');
  generateWeeklyDigest();
});

initDb();
app.listen(PORT, () => {
  console.log(`feedback-digest running on http://localhost:${PORT}`);
});

module.exports = app;
