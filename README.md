# feedback-digest

> Multi-source user feedback aggregator with sentiment analysis, feature request tracking, and AI-powered weekly digests for product teams.

## The Problem

Product teams drown in feedback scattered across App Store reviews, G2, Intercom conversations, NPS surveys, and support tickets. Nobody has time to read 200 reviews a week. They miss critical bugs, duplicated feature requests pile up untracked, and nobody knows what users actually want. Existing tools (UserVoice, Canny) are expensive or only handle one source.

## Features

- **Multi-source ingestion** — App Store, Google Play, G2, Trustpilot, Intercom, in-app surveys, custom API
- **Automatic sentiment analysis** — Positive/neutral/negative classification without ML frameworks
- **Category detection** — Auto-classifies as bug_report, feature_request, praise, complaint
- **Feature request clustering** — Deduplicates similar requests and tracks vote counts
- **Priority scoring** — Surfaces bugs, low ratings, and negative feedback first
- **Weekly AI digest** — AI-generated (or rule-based) executive summary every Monday
- **Trend analysis** — Daily sentiment trend charts, avg rating over time
- **Theme extraction** — Keyword frequency analysis across all feedback
- **Status tracking** — Mark feature requests as planned/in_progress/shipped/declined
- **Public ingest endpoint** — Drop-in SDK integration, no auth required

## Tech Stack

- **Node.js 18+** / Express
- **SQLite** (better-sqlite3, WAL mode)
- **node-cron** — weekly digest at Monday 8am
- **OpenAI GPT-4o-mini** (optional) — AI digest summaries
- **Lexicon-based NLP** — No external ML services required

## Installation

```bash
git clone https://github.com/Everaldtah/feedback-digest
cd feedback-digest
npm install
cp .env.example .env
```

## Running

```bash
npm run dev     # development
npm start       # production
node src/seed.js  # seed with demo data
```

## API Reference

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/feedback/ingest` | No | Ingest one or many feedback items |
| GET | `/feedback` | Yes | List feedback (filters: category, sentiment, days, search) |
| GET | `/feedback/stats/summary` | Yes | Stats breakdown |
| GET | `/sources` | Yes | List configured sources |
| POST | `/sources` | Yes | Add a source |
| GET | `/insights/feature-requests` | Yes | Top feature requests by votes |
| PATCH | `/insights/feature-requests/:id` | Yes | Update feature request status |
| GET | `/insights/themes` | Yes | Top keyword themes |
| GET | `/insights/trend` | Yes | Daily sentiment trend |
| GET | `/insights/priority` | Yes | High-priority items needing attention |
| POST | `/insights/digest` | Yes | Generate weekly digest |
| GET | `/insights/digests` | Yes | List past digests |

## Usage

### Add a feedback source
```bash
curl -X POST http://localhost:3001/sources \
  -H "x-api-key: changeme" -H "Content-Type: application/json" \
  -d '{"name": "App Store Reviews", "type": "app_store"}'
```

### Ingest feedback
```bash
# Single item
curl -X POST http://localhost:3001/feedback/ingest \
  -H "Content-Type: application/json" \
  -d '{"source_type": "app_store", "rating": 2, "body": "App crashes every time I try to export. Bug is blocking my workflow.", "feedback_date": "2026-04-01"}'

# Bulk ingest
curl -X POST http://localhost:3001/feedback/ingest \
  -H "Content-Type: application/json" \
  -d '[{"source_type": "g2", "rating": 5, "body": "Love it!"}, {"source_type": "intercom", "body": "Please add dark mode support"}]'
```

### Get feature requests
```bash
curl http://localhost:3001/insights/feature-requests -H "x-api-key: changeme"
```

### Generate weekly digest
```bash
curl -X POST http://localhost:3001/insights/digest -H "x-api-key: changeme"
```

### Run demo
```bash
node src/seed.js
```

## Monetization Model

| Plan | Price | Features |
|------|-------|---------|
| **Free** | $0 | 1 source, 100 feedback/month, manual digest |
| **Starter** | $29/mo | 5 sources, 2,000 feedback/month, weekly digest |
| **Growth** | $79/mo | Unlimited sources, AI digests, Slack/email, feature roadmap |
| **Enterprise** | $249/mo | SSO, custom integrations, multi-product, priority support |

**Target:** 500 product teams × $79/mo = **$39,500 MRR**

## License

MIT
