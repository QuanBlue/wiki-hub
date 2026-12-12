# Contributing to WikiHub

Thank you for your interest in contributing to **WikiHub**! Whether you are reporting a bug, improving documentation or translations, or submitting a code change, we appreciate your help.

Please review our [Code of Conduct](CODE_OF_CONDUCT.md) before participating. For security vulnerabilities, do **not** open a public issue — follow [SECURITY.md](SECURITY.md) instead.

## Getting Started

### Prerequisites

- **Docker 24+** and **Docker Compose v2**
- **Python 3.12+** and **Node.js 20+** (for local hybrid development outside Docker)

### Local Development Workflow

1. Fork and clone the repository, then create a feature branch from `master`:

   ```bash
   git clone https://github.com/<your-username>/wiki-hub.git
   cd wiki-hub
   cp .env.example .env
   ```

2. Run either the full Docker dev stack or the faster hybrid workflow (infrastructure in Docker, app processes on the host):

   **Hybrid workflow (recommended for day-to-day development):**

   ```bash
   make deps              # start PostgreSQL, Redis, and MinIO in Docker
   make install           # create backend virtualenv (backend/.venv) and install dev deps
   make install-frontend  # install frontend npm dependencies

   make dev-backend       # FastAPI with autoreload on http://localhost:8000
   make dev-worker        # arq background worker
   make dev-frontend      # Next.js dev server on http://localhost:3000
   ```

   **All-in-Docker development:**

   ```bash
   ./scripts/run.sh --dev
   ```

See [`docs/development.md`](docs/development.md) for backend layering rules, environment variable details, and Alembic migration guidelines (`make migration m="..."`, `make migrate-local`).

## Running Tests & Quality Checks

Before opening a pull request, run the relevant test and lint checks:

```bash
./scripts/test.sh --unit   # fast unit tests (no database required)
./scripts/test.sh          # full test suite with coverage
make check                 # lint (Ruff + ESLint), typecheck (mypy + tsc), and tests
make e2e                   # Playwright end-to-end tests
```

## UI & Help Page Guidelines

- **Design system**: All UI work must follow the **Wiki Workspace** design language defined in [`docs/design-system.md`](docs/design-system.md). Reuse semantic tokens from `frontend/app/globals.css` and UI primitives in `frontend/components/ui/`, ensure hover, active, keyboard-focus, responsive, and light/dark-mode behaviour for every interactive element, and use WikiHub modal components rather than `window.alert()` / `window.confirm()`.
- **In-app Help & AI knowledge sync**: If you update the in-app Help page (`frontend/components/help/help-content.en.tsx` or `frontend/components/help/help-content.vi.tsx`), regenerate the AI assistant's help assets and commit the updated JSON files:

  ```bash
  python3 scripts/build_help_knowledge.py
  python3 scripts/build_help_knowledge.py --check
  ```

  A backend test fails if `backend/app/assets/help_{en,vi}.json` is out of sync with the Help page source.

## Commit & Pull Request Etiquette

- Keep pull requests focused on a single bug fix, feature, or documentation improvement.
- Write clear, concise commit messages describing **what** changed and **why**.
- Include unit/integration tests for backend or frontend behavior changes, and update documentation (and EN/VI translations where applicable).
- For large features or architectural changes, open an issue first to align on the approach before investing significant time.
- Fill out the [Pull Request template](.github/PULL_REQUEST_TEMPLATE.md) and confirm all checks pass.

## License

WikiHub is licensed under the [Apache License, Version 2.0](LICENSE). By submitting a contribution, you agree that your work will be licensed under the Apache-2.0 License.
