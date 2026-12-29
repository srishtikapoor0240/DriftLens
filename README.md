# DriftLens

DriftLens is an AI observability and behavioral drift analysis platform designed for Large Language Models (LLMs).

The project focuses on tracking, analyzing, and visualizing how AI model behavior changes over time across prompts, responses, context, and system conditions. DriftLens aims to help developers and researchers better understand model consistency, response reliability, hallucination patterns, and behavioral drift in modern AI systems.

---

## Features

- Compare two prompts across a shared benchmark set and track behavioral drift
- Save prompt versions and view their analysis history
- Review benchmark runs, safety alerts, similarity heatmaps, and response clusters
- Export a report from the dashboard
- Use OpenAI or an OpenAI-compatible provider such as Ollama

---

## Tech Stack

### Frontend
- Single-page HTML/CSS/JavaScript dashboard (`frontend.html`)
- Served by the Express backend

### Backend
- Node.js 18+, Express, and Prisma
- PostgreSQL

### AI & Data
- OpenAI-compatible chat completions and embeddings
- PCA and k-means for response clustering

---

## Running Locally

The current implementation is a single-page dashboard (`frontend.html`) served by a Node.js + Express backend (`backend/`) that stores results in PostgreSQL through Prisma. You need Node.js 18 or newer.

```bash
cd backend
npm install
cp .env.example .env        # add OPENAI_API_KEY for LLM-backed actions
npm run db:dev              # local PostgreSQL, leave it running (skip if you have your own)
npm run db:push             # in a second terminal: create the tables
npm run seed                # optional: three sample prompt versions
npm run dev                 # start the server
```

Open http://localhost:5000. The same Express server serves both the dashboard and `/api/*`, so no separate frontend server or API URL configuration is needed.

- **Own PostgreSQL:** skip `npm run db:dev` and point `DATABASE_URL` in `.env` at your database.
- **No OpenAI key:** saved data and the dashboard remain available; LLM-backed actions require a configured provider. For [Ollama](https://ollama.com), set `OPENAI_BASE_URL=http://localhost:11434/v1`, `OPENAI_API_KEY=ollama`, and update `CHAT_MODELS` and `EMBEDDING_MODEL` to match models you have pulled. Keep the same `EMBEDDING_MODEL` once you have stored analyses.
- **Port 5000 taken** (macOS uses it for AirPlay Receiver): set `PORT=5001` in `.env` and open http://localhost:5001 instead.

The dashboard checks `/api/health` on startup, displays live data when the API and database are available, and labels built-in sample content with `DEMO DATA` when live data cannot be loaded.

---

## Vision

Modern AI systems are powerful, but understanding *how* and *why* model behavior changes remains difficult.

DriftLens aims to bridge that gap by providing:
- transparency into LLM behavior
- observability tooling for AI systems
- meaningful behavioral analytics
- insights into model reliability and drift patterns

---

## Contributing

Contributions, ideas, and discussions are welcome as the project evolves.

---

## License

This project is licensed under the MIT License.
