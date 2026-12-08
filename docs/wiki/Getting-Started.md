# Getting Started

> Run WikiHub locally in minutes with Docker Compose, or test it on Kubernetes with Helm.

**On this page:** [Docker Compose Quick Start](#docker-compose-quick-start) · [First Sign-in](#first-sign-in) · [Hybrid Local Development](#hybrid-local-development) · [Quick Kubernetes Trial](#quick-kubernetes-trial)

## Docker Compose Quick Start

Requires **Docker 24+** and **Docker Compose v2**.

```bash
git clone https://github.com/QuanBlue/wiki-hub.git
cd wiki-hub

./scripts/run.sh --dev   # development with hot reload
# or
./scripts/run.sh         # production-like local build
```

`./scripts/run.sh` automatically creates `.env` from `.env.example`, resolves busy host ports, runs Alembic migrations, seeds the bootstrap admin account, and waits until services are healthy.

| Service | Default URL |
|---|---|
| Frontend | `http://localhost:3000` |
| Backend API docs (Swagger / ReDoc) | `http://localhost:8000/docs` · `/redoc` |
| Health / readiness probes | `http://localhost:8000/health` · `/ready` |
| MinIO Console | `http://localhost:9001` |

Run `./scripts/run.sh --help` for flags such as `--fresh`, `--rebuild`, `--no-build`, `--logs`, and `--stop`.

## First Sign-in

By default in local development, `.env` seeds a protected bootstrap administrator:

- **Username**: `admin` (`WIKIHUB_ADMIN_USERNAME`)
- **Password**: `admin123` (`WIKIHUB_ADMIN_PASSWORD`)

> [!IMPORTANT]
> In production (`WIKIHUB_ENV=production`), WikiHub refuses to start with `admin123` or the placeholder `WIKIHUB_SECRET_KEY`. Always change both before exposing an instance.

Inside the app:
- Open **Help** (`:help` or the book icon in the top bar) for the built-in bilingual user guide.
- Press `Ctrl`/`⌘`+`K` from any page to search or run `:commands`.

## Hybrid Local Development

To run only PostgreSQL, Redis, and MinIO in Docker while running backend, worker, and frontend directly on your machine (requires Python 3.12+ and Node.js 20+):

```bash
cp .env.example .env
make deps              # starts postgres, redis, minio
make install           # backend virtualenv
make install-frontend  # frontend dependencies

make migrate-local
make seed
make dev-backend       # http://localhost:8000
make dev-worker        # background arq worker
make dev-frontend      # http://localhost:3000
```

## Quick Kubernetes Trial

With a local Kubernetes cluster (`kind`, `k3d`, `minikube`) and Helm 3.12+:

```bash
helm install wiki-hub oci://ghcr.io/quanblue/charts/wiki-hub \
  -n wikihub --create-namespace

# Retrieve the auto-generated admin password:
kubectl -n wikihub get secret wiki-hub-secrets \
  -o jsonpath='{.data.WIKIHUB_ADMIN_PASSWORD}' | base64 -d && echo

# Forward the web UI:
kubectl -n wikihub port-forward svc/wiki-hub-frontend 3000:3000
```

Open `http://localhost:3000` and sign in as `admin` with the password printed above.

---

<div align="center">

[← Features](Features) &nbsp;|&nbsp; [Installation →](Installation)

</div>
