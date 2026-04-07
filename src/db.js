'use strict';

const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = process.env.DATABASE_PATH || path.join(__dirname, '..', 'feedback.db');
let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
  }
  return db;
}

function initDb() {
  const db = getDb();
  db.exec(`
    CREATE TABLE IF NOT EXISTS sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,  -- app_store, google_play, g2, trustpilot, typeform, csv, api, intercom
      config TEXT DEFAULT '{}',  -- JSON config (API keys, store IDs, etc.)
      active INTEGER DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS feedback (
      id TEXT PRIMARY KEY,
      source_id TEXT REFERENCES sources(id),
      source_type TEXT NOT NULL,
      author TEXT,
      rating INTEGER,            -- 1-5 stars, null if N/A
      title TEXT,
      body TEXT NOT NULL,
      tags TEXT DEFAULT '[]',    -- JSON array
      sentiment TEXT,            -- positive, neutral, negative
      sentiment_score REAL,      -- -1.0 to 1.0
      category TEXT,             -- bug_report, feature_request, praise, complaint, question
      feature_request TEXT,      -- extracted feature request, if any
      priority_score INTEGER DEFAULT 0,
      feedback_date TEXT NOT NULL,
      metadata TEXT DEFAULT '{}',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS feature_requests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT,
      vote_count INTEGER DEFAULT 1,
      source_ids TEXT DEFAULT '[]',  -- JSON array of feedback IDs
      status TEXT DEFAULT 'new',     -- new, planned, in_progress, shipped, declined
      created_at TEXT DEFAULT (datetime('now')),
      updated_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS digests (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      period_start TEXT NOT NULL,
      period_end TEXT NOT NULL,
      summary TEXT NOT NULL,
      stats TEXT NOT NULL,           -- JSON
      top_themes TEXT NOT NULL,      -- JSON array
      top_feature_requests TEXT,     -- JSON array
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_feedback_source ON feedback(source_id);
    CREATE INDEX IF NOT EXISTS idx_feedback_date ON feedback(feedback_date);
    CREATE INDEX IF NOT EXISTS idx_feedback_category ON feedback(category);
    CREATE INDEX IF NOT EXISTS idx_feedback_sentiment ON feedback(sentiment);
  `);
  console.log('[db] Database initialized');
}

module.exports = { getDb, initDb };
