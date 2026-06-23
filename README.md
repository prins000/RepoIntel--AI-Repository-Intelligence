# 🧠 RepoIntel — AI-Powered Repository Intelligence Platform

> Understand any GitHub repository in minutes, not hours.

RepoIntel is a full-stack application that ingests GitHub repositories, analyzes their architecture, builds a searchable knowledge base using RAG (Retrieval-Augmented Generation), and provides AI-powered insights through an interactive dashboard.

## ✨ Features

- **🔗 GitHub Repository Ingestion** — Paste a URL and automatically fetch metadata, files, and structure
- **🔍 Code Parsing Engine** — Multi-language parser extracting functions, classes, imports, and dependencies (10+ languages)
- **📦 Intelligent Chunking** — Function-level chunking pipeline for optimal retrieval
- **🧠 RAG Question Answering** — Ask questions about any codebase with file-referenced AI answers
- **🏗️ Architecture Analysis** — Automatic layer detection, pattern recognition, and AI summaries
- **🔗 Dependency Graph** — Visualize dependencies, find critical files, and analyze change impact
- **⚡ Technology Detection** — Automatically identify 60+ frameworks, libraries, and tools
- **📝 AI Documentation Generator** — Generate README, architecture docs, onboarding guides, and API overviews
- **📊 Intelligence Dashboard** — Interactive charts, statistics, and repository insights

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React, Tailwind CSS v3, Framer Motion, Recharts |
| Backend | Node.js, Express |
| Database | PostgreSQL + pgvector |
| AI | Gemini API (embeddings + generation) |
| Search | Vector similarity (HNSW) + Full-text hybrid search |

## 🚀 Getting Started

### Prerequisites

- Node.js 18+
- PostgreSQL 15+ with pgvector extension
- GitHub Personal Access Token
- Gemini API Key

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd "Git repo analyser"
```

### 2. Set up the database

Create a PostgreSQL database and enable pgvector:

```sql
CREATE DATABASE repo_intelligence;
\c repo_intelligence
CREATE EXTENSION IF NOT EXISTS vector;
```

Then run the schema:

```bash
psql -d repo_intelligence -f database/schema.sql
```

### 3. Configure environment variables

```bash
cp server/.env.example server/.env
# Edit server/.env with your credentials:
# - DATABASE_URL
# - GITHUB_TOKEN
# - GEMINI_API_KEY
```

### 4. Install dependencies

```bash
cd server && npm install
cd ../client && npm install
```

### 5. Start development servers

Terminal 1 (Backend):
```bash
cd server && npm run dev
```

Terminal 2 (Frontend):
```bash
cd client && npm run dev
```

Visit **http://localhost:5173** to start analyzing repositories!

## 📁 Project Structure

```
├── client/                    # React + Vite frontend
│   ├── src/
│   │   ├── components/        # Reusable UI components
│   │   ├── pages/             # Page components
│   │   ├── services/          # API client
│   │   └── index.css          # Design system
│   └── ...
├── server/                    # Node.js + Express backend
│   ├── src/
│   │   ├── config/            # Database & environment
│   │   ├── routes/            # API route handlers
│   │   ├── services/          # Business logic
│   │   └── middleware/        # Error handling
│   └── ...
├── database/
│   └── schema.sql             # PostgreSQL schema
└── README.md
```

## 🔌 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/repositories` | Ingest a new repository |
| GET | `/api/repositories` | List all repositories |
| GET | `/api/repositories/:id` | Get repository details |
| DELETE | `/api/repositories/:id` | Delete repository |
| GET | `/api/repositories/:id/status` | Ingestion progress |
| POST | `/api/repositories/:id/ask` | Ask a question (RAG) |
| GET | `/api/repositories/:id/questions` | Question history |
| GET | `/api/repositories/:id/architecture` | Architecture analysis |
| GET | `/api/repositories/:id/dependencies` | Dependency graph |
| GET | `/api/repositories/:id/technologies` | Detected tech stack |
| POST | `/api/repositories/:id/documentation` | Generate documentation |

## 📄 License

MIT
