'use strict';

/**
 * seed.js — Populate demo data for feedback-digest.
 * Run: node src/seed.js
 */

require('dotenv').config();
const { initDb, getDb } = require('./db');
const { v4: uuidv4 } = require('uuid');
const { analyze } = require('./services/sentimentAnalyzer');

initDb();
const db = getDb();

// Create sources
const sources = [
  { id: uuidv4(), name: 'App Store Reviews', type: 'app_store' },
  { id: uuidv4(), name: 'G2 Reviews', type: 'g2' },
  { id: uuidv4(), name: 'Intercom Conversations', type: 'intercom' },
  { id: uuidv4(), name: 'In-App Survey', type: 'survey' },
];

for (const s of sources) {
  db.prepare('INSERT OR IGNORE INTO sources (id, name, type) VALUES (?, ?, ?)').run(s.id, s.name, s.type);
}

const sampleFeedback = [
  // App Store
  { source_id: sources[0].id, source_type: 'app_store', author: 'user_a', rating: 5, title: 'Love this app', body: 'This is the best productivity app I have used. Easy to use and intuitive interface.', feedback_date: daysAgo(2) },
  { source_id: sources[0].id, source_type: 'app_store', author: 'user_b', rating: 2, title: 'App crashes constantly', body: "The app crashes every time I try to export a report. This is really frustrating and broken. Can't use it reliably.", feedback_date: daysAgo(3) },
  { source_id: sources[0].id, source_type: 'app_store', author: 'user_c', rating: 3, title: 'Good but missing features', body: 'It would be great if you could add dark mode support. I would love to have a way to export data to CSV files as well.', feedback_date: daysAgo(4) },
  { source_id: sources[0].id, source_type: 'app_store', author: 'user_d', rating: 4, title: 'Very helpful', body: 'Really solid app. Works well for my team. Fast and reliable. Would recommend to others.', feedback_date: daysAgo(1) },
  { source_id: sources[0].id, source_type: 'app_store', author: 'user_e', rating: 1, title: 'Does not work', body: "Can't login after the latest update. Getting an error every time. Broken app, please fix this bug.", feedback_date: daysAgo(5) },

  // G2
  { source_id: sources[1].id, source_type: 'g2', author: 'reviewer_f', rating: 4, title: 'Great for small teams', body: 'We switched from Jira and love the simplicity. The integration with Slack is excellent. Would love an API for custom automations.', feedback_date: daysAgo(6) },
  { source_id: sources[1].id, source_type: 'g2', author: 'reviewer_g', rating: 5, title: 'Best in class', body: 'Outstanding product. The analytics dashboard is brilliant and gives us exactly the insights we need.', feedback_date: daysAgo(7) },
  { source_id: sources[1].id, source_type: 'g2', author: 'reviewer_h', rating: 2, title: 'Overpriced for what you get', body: 'Good concept but too expensive compared to alternatives. The pricing model is confusing. Missing key features competitors have.', feedback_date: daysAgo(8) },

  // Intercom
  { source_id: sources[2].id, source_type: 'intercom', author: 'john@acme.com', title: 'Feature request: bulk export', body: 'Hi, could you please add bulk export functionality? We need to export all records to Excel. This would be really helpful for our finance team.', feedback_date: daysAgo(2) },
  { source_id: sources[2].id, source_type: 'intercom', author: 'sarah@beta.io', title: 'Cannot connect to Salesforce', body: "The Salesforce integration is not working. Getting an authentication error. This is blocking our sales team. Please fix this bug urgently.", feedback_date: daysAgo(1) },
  { source_id: sources[2].id, source_type: 'intercom', author: 'mike@gamma.co', title: 'Love the new dashboard', body: 'The new analytics dashboard is amazing! Our team is using it every day now. Really great work on the recent update.', feedback_date: daysAgo(3) },

  // Survey
  { source_id: sources[3].id, source_type: 'survey', author: 'anonymous', rating: 4, body: 'Very easy to set up and the onboarding was smooth. I wish there was a mobile app though.', feedback_date: daysAgo(4) },
  { source_id: sources[3].id, source_type: 'survey', author: 'anonymous', rating: 3, body: 'Works okay but would be great if we could customize the dashboard layout. Also please add dark mode.', feedback_date: daysAgo(5) },
  { source_id: sources[3].id, source_type: 'survey', author: 'anonymous', rating: 5, body: 'Excellent product. The support team is fantastic and always helpful. Highly recommend!', feedback_date: daysAgo(2) },
  { source_id: sources[3].id, source_type: 'survey', author: 'anonymous', rating: 2, body: "Too slow when loading large datasets. The performance needs improvement. Also can't export to PDF which is frustrating.", feedback_date: daysAgo(3) },
];

function daysAgo(n) {
  const d = new Date(Date.now() - n * 86400000);
  return d.toISOString().split('T')[0];
}

let count = 0;
for (const item of sampleFeedback) {
  const analysis = analyze(`${item.title || ''} ${item.body}`);
  const id = uuidv4();
  let priorityScore = 50;
  if (analysis.category === 'bug_report') priorityScore += 30;
  if (analysis.category === 'feature_request') priorityScore += 20;
  if (analysis.sentiment === 'negative') priorityScore += 15;
  if (item.rating !== undefined && item.rating <= 2) priorityScore += 20;

  db.prepare(`
    INSERT INTO feedback (id, source_id, source_type, author, rating, title, body, sentiment, sentiment_score, category, feature_request, priority_score, feedback_date, metadata)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '{}')
  `).run(id, item.source_id, item.source_type, item.author, item.rating || null,
    item.title || null, item.body, analysis.sentiment, analysis.score,
    analysis.category, analysis.feature_request, priorityScore, item.feedback_date);
  count++;
}

console.log(`✅ Seeded ${count} feedback items across ${sources.length} sources`);
console.log('\nTry these endpoints:');
console.log('  GET  /feedback/stats/summary?days=30');
console.log('  GET  /insights/feature-requests');
console.log('  GET  /insights/themes');
console.log('  POST /insights/digest');
