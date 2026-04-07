'use strict';

const { getDb } = require('../db');
const { extractThemes } = require('./sentimentAnalyzer');
const axios = require('axios');

async function generateWeeklyDigest() {
  const db = getDb();
  const now = new Date();
  const periodEnd = now.toISOString().split('T')[0];
  const periodStart = new Date(now - 7 * 86400000).toISOString().split('T')[0];

  // Gather stats
  const total = db.prepare("SELECT COUNT(*) as c FROM feedback WHERE feedback_date BETWEEN ? AND ?").get(periodStart, periodEnd);
  const bySentiment = db.prepare("SELECT sentiment, COUNT(*) as count FROM feedback WHERE feedback_date BETWEEN ? AND ? GROUP BY sentiment").all(periodStart, periodEnd);
  const byCategory = db.prepare("SELECT category, COUNT(*) as count FROM feedback WHERE feedback_date BETWEEN ? AND ? GROUP BY category ORDER BY count DESC").all(periodStart, periodEnd);
  const avgRating = db.prepare("SELECT ROUND(AVG(rating),2) as avg FROM feedback WHERE rating IS NOT NULL AND feedback_date BETWEEN ? AND ?").get(periodStart, periodEnd);
  const topFeatureRequests = db.prepare("SELECT * FROM feature_requests WHERE status='new' ORDER BY vote_count DESC LIMIT 5").all();
  const highPriority = db.prepare("SELECT COUNT(*) as c FROM feedback WHERE priority_score >= 70 AND feedback_date BETWEEN ? AND ?").get(periodStart, periodEnd);

  const sentimentMap = {};
  for (const s of bySentiment) sentimentMap[s.sentiment] = s.count;

  const stats = {
    total: total.c,
    high_priority: highPriority.c,
    positive: sentimentMap.positive || 0,
    negative: sentimentMap.negative || 0,
    neutral: sentimentMap.neutral || 0,
    avg_rating: avgRating.avg,
    categories: byCategory,
  };

  // Get all feedback for theme extraction
  const allFeedback = db.prepare("SELECT title, body, category, sentiment FROM feedback WHERE feedback_date BETWEEN ? AND ?").all(periodStart, periodEnd);
  const themes = extractThemes(allFeedback, 8);

  // Build digest text
  let summary;
  const openaiKey = process.env.OPENAI_API_KEY;

  if (openaiKey && allFeedback.length > 0) {
    try {
      summary = await generateAISummary(stats, themes, topFeatureRequests, allFeedback.slice(0, 20), openaiKey);
    } catch (err) {
      console.error('[digest] OpenAI failed, using rule-based summary', err.message);
      summary = buildRuleBasedSummary(stats, themes, topFeatureRequests, periodStart, periodEnd);
    }
  } else {
    summary = buildRuleBasedSummary(stats, themes, topFeatureRequests, periodStart, periodEnd);
  }

  // Save digest
  db.prepare(`
    INSERT INTO digests (period_start, period_end, summary, stats, top_themes, top_feature_requests)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    periodStart, periodEnd, summary,
    JSON.stringify(stats),
    JSON.stringify(themes),
    JSON.stringify(topFeatureRequests)
  );

  return {
    period_start: periodStart,
    period_end: periodEnd,
    summary,
    stats,
    top_themes: themes,
    top_feature_requests: topFeatureRequests,
  };
}

async function generateAISummary(stats, themes, featureRequests, sampleFeedback, apiKey) {
  const prompt = `You are a product manager summarizing a week of user feedback. Write a crisp executive digest (max 300 words) with:
1. Overall sentiment trend
2. Top 3 themes and what they mean for the product
3. Most requested features
4. Critical issues needing immediate attention
5. One recommended action for the product team

Stats: ${JSON.stringify(stats)}
Top themes: ${themes.map(t => t.word).join(', ')}
Top feature requests: ${featureRequests.map(f => f.title).join('; ')}
Sample feedback: ${sampleFeedback.slice(0, 5).map(f => f.body).join(' | ')}`;

  const resp = await axios.post(
    'https://api.openai.com/v1/chat/completions',
    {
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 400,
    },
    { headers: { Authorization: `Bearer ${apiKey}` }, timeout: 30000 }
  );
  return resp.data.choices[0].message.content;
}

function buildRuleBasedSummary(stats, themes, featureRequests, periodStart, periodEnd) {
  const total = stats.total;
  if (total === 0) return `No feedback received for ${periodStart} to ${periodEnd}.`;

  const positiveRate = total > 0 ? Math.round((stats.positive / total) * 100) : 0;
  const negativeRate = total > 0 ? Math.round((stats.negative / total) * 100) : 0;

  let summary = `## Weekly Feedback Digest (${periodStart} → ${periodEnd})\n\n`;
  summary += `**${total} feedback items** collected this week.\n\n`;

  summary += `### Sentiment\n`;
  summary += `- 😊 Positive: ${stats.positive} (${positiveRate}%)\n`;
  summary += `- 😐 Neutral: ${stats.neutral}\n`;
  summary += `- 😠 Negative: ${stats.negative} (${negativeRate}%)\n`;
  if (stats.avg_rating) summary += `- ⭐ Avg Rating: ${stats.avg_rating}/5\n`;

  if (stats.high_priority > 0) {
    summary += `\n### ⚠️ High Priority\n${stats.high_priority} item(s) need immediate attention (bugs, low ratings, negative feedback).\n`;
  }

  if (themes.length > 0) {
    summary += `\n### Top Themes\n`;
    themes.slice(0, 5).forEach(t => {
      summary += `- **${t.word}** (mentioned ${t.count}x)\n`;
    });
  }

  if (featureRequests.length > 0) {
    summary += `\n### Top Feature Requests\n`;
    featureRequests.forEach(fr => {
      summary += `- ${fr.title} (${fr.vote_count} vote${fr.vote_count > 1 ? 's' : ''})\n`;
    });
  }

  const topCategory = stats.categories[0];
  if (topCategory) {
    summary += `\n### Recommended Action\nMost feedback this week is "${topCategory.category}" (${topCategory.count} items). `;
    if (topCategory.category === 'bug_report') {
      summary += 'Prioritize a bug-fix sprint before next release.';
    } else if (topCategory.category === 'feature_request') {
      summary += 'Review the top feature requests and add top items to the roadmap.';
    } else if (topCategory.category === 'praise') {
      summary += 'Users are happy — good time to ask for referrals or case studies.';
    } else {
      summary += 'Review and respond to complaint tickets to improve retention.';
    }
  }

  return summary;
}

module.exports = { generateWeeklyDigest };
