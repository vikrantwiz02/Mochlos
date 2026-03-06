# Mochlos 🏛️

> **Automate your Selection Engineering for GSoC, BSoC, ESoC, and C4GT.**

Mochlos is a full-stack platform that transforms open-source program applications from guesswork into data-driven engineering. It surfaces the right organisations, filters beginner-friendly issues with NLP, generates AI-reviewed proposals, and monitors community sentiment — all in one unified dashboard.

---

## Table of Contents

1. [Architecture](#architecture)
2. [Modules](#modules)
3. [Quick Start](#quick-start)
4. [Environment Variables](#environment-variables)
5. [CLI Tool](#cli-tool)
6. [API Documentation](#api-documentation)
7. [Development Setup](#development-setup)
8. [Running Tests](#running-tests)
9. [Seeding Data](#seeding-data)
10. [Project Structure](#project-structure)

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Nginx (:80)                          │
│              Reverse Proxy / Static Files                   │
└────────────────┬────────────────────┬───────────────────────┘
                 │                    │
        ┌────────▼───────┐   ┌────────▼────────┐
        │  React + Vite  │   │  Django DRF     │
        │  Frontend (:3000)  │  Backend (:8000) │
        └────────────────┘   └────────┬────────┘
                                      │
              ┌───────────────────────┼───────────────────────┐
              │                       │                       │
    ┌─────────▼──────┐    ┌──────────▼──────┐   ┌────────────▼───┐
    │  PostgreSQL 16 │    │  Redis 7         │   │  ChromaDB      │
    │  Primary DB    │    │  Cache + Queue   │   │  Vector Store  │
    └────────────────┘    └──────────┬───────┘   └────────────────┘
                                     │
                          ┌──────────▼────────┐
                          │  Celery Workers    │
                          │  (4 named queues)  │
                          └───────────────────┘
```

**Stack summary:**

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS, TanStack Query, Zustand, Recharts |
| Backend | Django 5.0.4, Django REST Framework 3.15.2, SimpleJWT |
| Task Queue | Celery 5.4.0, Redis 7, django-celery-beat |
| Databases | PostgreSQL 16 (primary), ChromaDB 0.5.3 (vectors), Redis (cache) |
| AI / LLM | OpenAI GPT-4o-mini, text-embedding-3-small |
| CLI | Node.js 20 + TypeScript, Commander, execa, chalk |
| Infrastructure | Docker Compose, Nginx |

---

## Modules

### 1. Repo-Intel Data Engine

Analyses GitHub organisations to surface the best fit for applicants.

| Metric | Algorithm | Threshold |
|--------|-----------|-----------|
| **Bus Factor** | Top-N contributors > 50% of 52-week commits | N < 3 → "High Risk" |
| **MRI** (Mentor Responsiveness Index) | Average first maintainer response to PRs | ≤ 48 h → "Good" |
| **Success Heatmap** | Directory-level frequency from historical GSoC projects | Top hot dirs surfaced |
| **Goldilocks Score** | `0.40 × BF + 0.40 × MRI + 0.20 × Heatmap` (0-100) | Higher = better fit |

### 2. GFI 2.0 — Automated Contribution Pipeline

NLP difficulty classifier for GitHub issues using a weighted regex battery:

- **HARD clues** (14 patterns, weights +12 → +30): `architectur`, `refactor`, `breaking change`, `race condition`, …
- **EASY clues** (9 patterns, weights -5 → -20): `good first issue`, `documentation`, `typo`, `one-line`, …
- Labels: `easy (<30)` · `medium (30-55)` · `hard (55-75)` · `anti_gfi (≥75)`

LLM context briefs (GPT-4o-mini) enrich each issue with relevant file lists and a 400-word technical brief.

### 3. AI-Powered Proposal Architect

- **RAG Gap Analysis** — embeds your draft, queries ChromaDB for top-3 winner proposals from the same org, and returns a structured JSON report covering 5 required sections: Deliverables, Tech Stack, Potential Risks, Bio, Post-programme Commitment.
- **ERP-style Gantt** — topological sort (Kahn's algorithm) on your deliverables, auto-scaled to 9 weeks (175 h) or 18 weeks (350 h).
- Fallback to rule-based analysis when no OpenAI key is configured.

### 4. Community Sentiment Monitor

- Polls Slack / Discord channels for mentor signals using 12 regex clue patterns (`"I'd love to see"`, `"stay away from"`, `"must use"`, …)
- LLM extracts structured `{signal, tech_entity, clue_type}` tuples.
- Daily **"Mentor Mood" digest** generated at 08:00 UTC and served via `/api/sentiment/digests/`.

---

## Quick Start

### Prerequisites

- Docker ≥ 24 and Docker Compose v2
- An OpenAI API key (optional — platform degrades gracefully without one)
- A GitHub Personal Access Token (required for Repo-Intel analysis)

### 1. Clone and configure

```bash
git clone https://github.com/yourname/mochlos.git
cd mochlos
cp backend/.env.example backend/.env
# Edit backend/.env — set GITHUB_TOKEN and OPENAI_API_KEY at minimum
```

### 2. Start all services

```bash
docker compose up --build
```

This starts:
- `postgres` on 5432
- `redis` on 6379
- `chromadb` on 8001
- `backend` (Django + Gunicorn) on 8000
- `celery_worker` (4 queues)
- `celery_beat` (periodic tasks)
- `frontend` (Vite dev server) on 3000
- `nginx` on **80** → visit [http://localhost](http://localhost)

### 3. Run migrations and seed

```bash
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py seed_orgs --analyze
```

`seed_orgs` adds 6 curated organisations (Django, Wikimedia, CERN-HSF, Public Lab, CircuitVerse, Postman). The `--analyze` flag immediately triggers the full Repo-Intel pipeline for each.

### 4. Create a superuser

```bash
docker compose exec backend python manage.py createsuperuser
```

---

## Environment Variables

Copy `backend/.env.example` to `backend/.env` and fill in:

| Variable | Required | Description |
|----------|----------|-------------|
| `SECRET_KEY` | ✅ | Django secret key |
| `DEBUG` | | `True` for development |
| `DATABASE_URL` | ✅ | PostgreSQL DSN |
| `REDIS_URL` | ✅ | Redis DSN |
| `CHROMA_HOST` | ✅ | ChromaDB host (default: `chromadb`) |
| `CHROMA_PORT` | | ChromaDB port (default: `8001`) |
| `GITHUB_TOKEN` | ✅ | GitHub PAT for API calls |
| `OPENAI_API_KEY` | | OpenAI key — platform works without it |
| `SLACK_BOT_TOKEN` | | For Sentiment Monitor Slack integration |
| `DISCORD_BOT_TOKEN` | | For Sentiment Monitor Discord integration |
| `ALLOWED_HOSTS` | | Comma-separated hostnames |
| `CORS_ALLOWED_ORIGINS` | | Comma-separated frontend origins |

---

## CLI Tool

The `mochlos` CLI validates your Git workflow before pushing.

### Install

```bash
cd cli
npm install
npm run build
npm link          # creates the `mochlos` binary globally
```

### Commands

```bash
# Validate current branch, latest commit, and linting
mochlos validate

# Install as a pre-push git hook in the current repo
mochlos hook:install

# Set your Mochlos dashboard URL and API token
mochlos config set --url http://localhost --token <jwt>
```

### Validation checks

| Check | Rule |
|-------|------|
| **Commit message** | Conventional commits: `type(scope)?: description` |
| **Branch name** | `(gsoc\|bsoc\|esoc\|c4gt)\d{2}/issue-\d+/[\w-]+` |
| **Lint** | `npm run lint` (JS/TS) or `black --check` + `flake8` (Python) |

Results are uploaded to the Mochlos dashboard if a server URL is configured.

---

## API Documentation

Interactive Swagger UI is available at:

```
http://localhost/api/docs/
```

ReDoc variant:

```
http://localhost/api/redoc/
```

### Key endpoints

| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/auth/register/` | Create account |
| `POST` | `/api/auth/token/` | Obtain JWT pair |
| `POST` | `/api/auth/token/refresh/` | Refresh access token |
| `PUT` | `/api/auth/onboarding/` | Set programs + stacks |
| `GET` | `/api/repo-intel/organisations/` | List orgs (sorted by Goldilocks) |
| `POST` | `/api/repo-intel/organisations/{id}/analyze/` | Trigger analysis pipeline |
| `GET` | `/api/repo-intel/organisations/{id}/heatmap/` | Success heatmap data |
| `GET` | `/api/repo-intel/issues/` | List issues (filter by difficulty) |
| `POST` | `/api/repo-intel/issues/{id}/context/` | Generate LLM context brief |
| `GET/POST` | `/api/proposals/proposals/` | List / create proposals |
| `POST` | `/api/proposals/proposals/{id}/analyze/` | Run RAG gap analysis |
| `POST` | `/api/proposals/proposals/{id}/gantt/` | Generate Gantt chart |
| `GET` | `/api/sentiment/signals/` | Live sentiment signals |
| `GET` | `/api/sentiment/digests/` | Daily mentor mood digests |
| `POST` | `/api/contribution/sessions/{id}/validate/` | Upload validation run |

---

## Development Setup

### Backend (without Docker)

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

# Start dependencies (Postgres, Redis, ChromaDB) via Docker
docker compose up postgres redis chromadb -d

cp .env.example .env  # edit as needed
python manage.py migrate
python manage.py runserver
```

Celery workers:

```bash
# In a second terminal
celery -A config worker -Q default,repo_intel,sentiment,proposals -l info

# In a third terminal (periodic tasks)
celery -A config beat -l info
```

### Frontend (without Docker)

```bash
cd frontend
npm install
npm run dev       # starts Vite dev server on :3000
```

### CLI (development)

```bash
cd cli
npm install
npm run dev       # ts-node watch mode
```

---

## Running Tests

```bash
cd backend
pytest -v
```

Tests cover:

- `TestBusFactor` — high risk / safe / empty contributor stats
- `TestMRI` — excellent / poor / empty PR sets  
- `TestNLPFilter` — anti-GFI refactor task / easy documentation task
- `TestGanttGenerator` — 175 h default chart / topological dependency ordering

---

## Seeding Data

The `seed_orgs` management command pre-loads 6 curated organisations:

| Organisation | Focus |
|-------------|-------|
| Django | Python web framework |
| Wikimedia | Free knowledge |
| CERN-HSF | High Energy Physics |
| Public Lab | Environmental tech |
| CircuitVerse | Digital circuit simulator |
| Postman | API tooling |

```bash
# Seed only (no analysis)
python manage.py seed_orgs

# Seed + trigger Celery analysis pipeline for each org
python manage.py seed_orgs --analyze
```

Golden (winner) proposals can be ingested into ChromaDB via the admin panel at `/admin/` or via the REST API.

---

## Project Structure

```
mochlos/
├── docker-compose.yml
├── nginx/
│   └── nginx.conf
├── backend/
│   ├── manage.py
│   ├── requirements.txt
│   ├── Dockerfile
│   ├── pytest.ini
│   ├── .env.example
│   ├── config/
│   │   ├── settings.py
│   │   ├── urls.py
│   │   ├── celery.py
│   │   └── wsgi.py
│   ├── apps/
│   │   ├── accounts/       # Custom User model, auth views
│   │   ├── repo_intel/     # Org/Repo/Issue models + 6 analysis services
│   │   │   ├── services/
│   │   │   │   ├── bus_factor.py
│   │   │   │   ├── mri_calculator.py
│   │   │   │   ├── heatmap_service.py
│   │   │   │   ├── nlp_issue_filter.py
│   │   │   │   ├── goldilocks.py
│   │   │   │   └── context_provider.py
│   │   │   └── management/commands/seed_orgs.py
│   │   ├── proposal/       # Proposal + RAG + Gantt
│   │   │   └── services/
│   │   │       ├── rag_engine.py
│   │   │       └── gantt_generator.py
│   │   ├── sentiment/      # Channels, Clues, Digests
│   │   │   └── services/
│   │   │       ├── scanner.py
│   │   │       └── digest_generator.py
│   │   └── contribution/   # Sessions, Git validation
│   └── tests/
│       └── test_core_services.py
├── cli/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts
│       ├── config.ts
│       ├── validators/index.ts
│       ├── api/client.ts
│       └── hooks/install.ts
└── frontend/
    ├── index.html
    ├── vite.config.ts
    ├── tailwind.config.js
    └── src/
        ├── main.tsx
        ├── App.tsx
        ├── types/index.ts
        ├── store/authStore.ts
        ├── lib/
        │   ├── apiClient.ts
        │   └── queryClient.ts
        ├── components/
        │   ├── Layout/Layout.tsx
        │   ├── Proposal/
        │   │   ├── GapReportView.tsx
        │   │   └── GanttChartView.tsx
        │   └── ui/LoadingSpinner.tsx
        └── pages/
            ├── LoginPage.tsx
            ├── OnboardingPage.tsx
            ├── DashboardPage.tsx
            ├── DiscoveryPage.tsx
            ├── OrgDetailPage.tsx
            ├── IssuesPage.tsx
            ├── IssueDetailPage.tsx
            ├── ProposalsPage.tsx
            ├── ProposalEditorPage.tsx
            └── SentimentPage.tsx
```

---

## Licence

MIT — see [LICENSE](LICENSE).
