# Development

> Local setup, architecture conventions, quality gates, migrations, and CI/CD workflows.

**On this page:** [System Architecture](#system-architecture) · [Local Tooling & Commands](#local-tooling--commands) · [Quality Gates & Tests](#quality-gates--tests) · [Migrations & Help Knowledge](#migrations--help-knowledge) · [CI/CD Workflows](#cicd-workflows)

Full contributor notes live in [`docs/architecture.md`](https://github.com/QuanBlue/wiki-hub/blob/master/docs/architecture.md), [`docs/development.md`](https://github.com/QuanBlue/wiki-hub/blob/master/docs/development.md), and [`AGENTS.md`](https://github.com/QuanBlue/wiki-hub/blob/master/AGENTS.md).

## System Architecture

WikiHub is a **modular monolith**:

```text
Browser
  │
  ▼
Next.js 16 (App Router, Tailwind CSS v4, Tiptap 3, Yjs, HTTP + WS proxy ws-proxy-server.mjs)
  │
  ▼
FastAPI (HTTP / SSE / WebSockets + pycrdt, Routers -> Services -> Repositories -> SQLAlchemy async)
  │
  ├──▶ PostgreSQL 16 (pgvector, full-text search, adjacency-list pages, page_collab_states, revisions)
  ├──▶ Redis 7       (arq job queue, collab/chat pub/sub, presence, rate limits, embedding query cache)
  └──▶ MinIO / S3    (attachments, chunked uploads, export packages)
         ▲
  arq worker (same backend image, different entrypoint)
```

## Local Tooling & Commands

```bash
./scripts/run.sh --dev   # hot-reload Docker dev environment (backend + frontend + deps)
```

Or run backend/worker/frontend on host with infra in Docker:

```bash
make deps                # postgres, redis, minio
make install             # backend venv (Python 3.12+)
make install-frontend    # frontend node_modules (Node 20+)

make dev-backend         # uvicorn --reload on :8000
make dev-worker          # arq worker
make dev-frontend        # next dev on :3000
```

## Quality Gates & Tests

```bash
make check               # ruff, mypy, eslint, tsc, pytest, vitest
./scripts/test.sh        # full backend test suite + coverage
./scripts/test.sh --unit # unit tests (no DB required)
make e2e                 # Playwright end-to-end suite
```

Helm chart verification:

```bash
helm lint deploy/helm/wiki-hub
helm template wiki-hub deploy/helm/wiki-hub >/dev/null
```

## Migrations & Help Knowledge

```bash
make migration m="describe change"   # autogenerate Alembic revision
make migrate-local                   # apply locally
make downgrade                       # roll back one revision
```

The AI assistant answers "how do I..." questions directly from the Help page text (`frontend/components/help/help-content.{en,vi}.tsx`), mirrored to `backend/app/assets/help_{en,vi}.json`. After editing Help content, regenerate and verify:

```bash
python scripts/build_help_knowledge.py
python scripts/build_help_knowledge.py --check
```

## CI/CD Workflows

| Workflow | Trigger | Purpose |
|---|---|---|
| `release-images.yml` | Push to `main`/`master`, `v*.*.*` tag, manual | Lints Helm chart, builds & pushes `wiki-hub-backend` and `wiki-hub-frontend` to GHCR (`:edge` + `:sha-<short>` on `main`/`master`; semver + `:latest` on stable `v*.*.*` tags), triggers `release.yml` & `chart.yml` on tags |
| `release.yml` | Called by `release-images.yml` on `v*.*.*` tag, manual | Validates `CHANGELOG.md` & `Chart.yaml`, packages & keyless-signs `wiki-hub-<ver>.tgz`, creates GitHub Release |
| `chart.yml` | Called after `release.yml`, manual | Verifies release chart signature, pushes OCI chart to `ghcr.io/quanblue/charts/wiki-hub`, signs digest with Cosign, pushes `artifacthub-repo.yml` metadata |
| `wiki.yml` | Push to `docs/wiki/**` on `master`, manual | Mirrors `docs/wiki/` to `<repo>.wiki.git` |
| `pages.yml` | Push to `site/**` on `master`, manual | Deploys static landing page (`site/`) to GitHub Pages |

---

<div align="center">

[← Permissions and Security](Permissions-and-Security) &nbsp;|&nbsp; [Releases →](Releases)

</div>
