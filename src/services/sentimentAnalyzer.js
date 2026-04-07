'use strict';

/**
 * Lightweight sentiment analyzer + feedback classifier.
 * Uses a lexicon-based approach (no ML deps needed).
 * Falls back to rule-based classification.
 */

const POSITIVE_WORDS = new Set([
  'love', 'great', 'excellent', 'amazing', 'fantastic', 'wonderful', 'best', 'perfect',
  'outstanding', 'brilliant', 'helpful', 'easy', 'intuitive', 'fast', 'reliable', 'smooth',
  'awesome', 'superb', 'impressed', 'recommend', 'happy', 'satisfied', 'works', 'good',
  'nice', 'useful', 'solid', 'clean', 'efficient', 'responsive'
]);

const NEGATIVE_WORDS = new Set([
  'bug', 'broken', 'crash', 'error', 'slow', 'frustrating', 'annoying', 'terrible', 'horrible',
  'awful', 'useless', 'disappointed', 'broken', 'fails', 'problem', 'issue', 'difficult', 'confusing',
  'complicated', 'missing', 'worst', 'hate', 'garbage', 'unusable', 'buggy', 'laggy', 'freeze',
  'glitch', 'wrong', 'bad', 'poor', 'expensive', 'overpriced', 'lack'
]);

const FEATURE_REQUEST_PATTERNS = [
  /would (?:love|like|appreciate|want|need|be great) (?:to have|if|a|an|the)/i,
  /please (?:add|include|implement|support|consider|build)/i,
  /(?:wish|hoping|hope) (?:you|there was|it had|for)/i,
  /(?:missing|need|needs|lacks?) (?:a|an|the)? feature/i,
  /(?:can you|could you|will you) (?:add|implement|build|support)/i,
  /it would be (?:great|amazing|helpful|nice|useful|awesome) (?:to|if)/i,
  /feature request/i,
  /please (?:make|allow|enable|give us|let us)/i,
];

const BUG_PATTERNS = [
  /(?:app|it|this) (?:crashes?|freezes?|hangs?|broken|doesn'?t work)/i,
  /(?:getting|keeps? getting|shows?) (?:an? )?error/i,
  /(?:can'?t|cannot|unable to) (?:login|sign in|access|load|open|save|submit)/i,
  /bug(?:gy)?/i,
  /not working/i,
];

/**
 * Analyze sentiment of text. Returns {sentiment, score, category, feature_request}.
 */
function analyze(text) {
  if (!text) return { sentiment: 'neutral', score: 0, category: 'other', feature_request: null };

  const words = text.toLowerCase().split(/\W+/).filter(Boolean);
  let positiveCount = 0;
  let negativeCount = 0;

  for (const word of words) {
    if (POSITIVE_WORDS.has(word)) positiveCount++;
    if (NEGATIVE_WORDS.has(word)) negativeCount++;
  }

  const total = positiveCount + negativeCount;
  let score = 0;
  if (total > 0) {
    score = (positiveCount - negativeCount) / total;
  }

  // Adjust score based on text length (longer negative texts score worse)
  if (words.length > 50 && negativeCount > positiveCount) {
    score = Math.min(score, -0.3);
  }

  let sentiment;
  if (score > 0.15) sentiment = 'positive';
  else if (score < -0.15) sentiment = 'negative';
  else sentiment = 'neutral';

  // Classify category
  let category = 'general';
  let featureRequest = null;

  // Check for feature request
  for (const pattern of FEATURE_REQUEST_PATTERNS) {
    if (pattern.test(text)) {
      category = 'feature_request';
      // Extract the feature request sentence
      const sentences = text.split(/[.!?]+/);
      for (const sentence of sentences) {
        if (pattern.test(sentence) && sentence.trim().length > 10) {
          featureRequest = sentence.trim();
          break;
        }
      }
      if (!featureRequest) featureRequest = text.substring(0, 200);
      break;
    }
  }

  // Check for bug report
  if (category === 'general') {
    for (const pattern of BUG_PATTERNS) {
      if (pattern.test(text)) {
        category = 'bug_report';
        break;
      }
    }
  }

  // Rating-based classification
  if (category === 'general') {
    if (sentiment === 'positive') category = 'praise';
    else if (sentiment === 'negative') category = 'complaint';
  }

  return {
    sentiment,
    score: Math.round(score * 100) / 100,
    category,
    feature_request: featureRequest,
  };
}

/**
 * Extract common themes from an array of feedback items.
 */
function extractThemes(feedbackItems, topN = 10) {
  const wordFreq = {};
  const stopWords = new Set(['the', 'a', 'an', 'is', 'it', 'in', 'on', 'at', 'to', 'for', 'of', 'and', 'or', 'but', 'this', 'that', 'with', 'have', 'has', 'be', 'was', 'are', 'not', 'i', 'my', 'we', 'you', 'your', 'they', 'their', 'can', 'would', 'could', 'should', 'will', 'do', 'did', 'been', 'from', 'by', 'as', 'up', 'so', 'if', 'its', 'our', 'no', 'just', 'very', 'also', 'more', 'when', 'what', 'how', 'there', 'about', 'which']);

  for (const item of feedbackItems) {
    const text = `${item.title || ''} ${item.body || ''}`.toLowerCase();
    const words = text.split(/\W+/).filter(w => w.length > 3 && !stopWords.has(w));
    for (const w of words) {
      wordFreq[w] = (wordFreq[w] || 0) + 1;
    }
  }

  return Object.entries(wordFreq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([word, count]) => ({ word, count }));
}

module.exports = { analyze, extractThemes };
