# WikiHub

**The open-source, self-hosted alternative to Confluence and Notion.**
Spaces, hierarchical pages, a rich Tiptap editor with immutable revision history, attachments, Confluence migration, offline export, real-time team messaging, and an optional AI assistant — all on infrastructure you control.

[Website](https://wikihub.thanhquan.dev/) · [GitHub](https://github.com/QuanBlue/wikihub) · [Wiki](https://github.com/QuanBlue/wikihub/wiki) · [Demo & Screenshots](https://github.com/QuanBlue/wikihub/tree/master/docs/demo)

![WikiHub page view](https://raw.githubusercontent.com/QuanBlue/wikihub/master/docs/demo/assets/screenshot-page.png)

## What it includes

By default this chart deploys a self-contained WikiHub stack:

- **Backend API** (`ghcr.io/quanblue/wikihub-backend`) — FastAPI + Alembic + Pandoc + Chromium export
- **Background Worker** (`arq`) — imports, exports, scheduled backups, knowledge graph, and optional AI indexing
- **Database Migration & Seed Job** — runs `alembic upgrade head && python -m scripts.seed`
- **Frontend** (`ghcr.io/quanblue/wikihub-frontend`) — Next.js 16 standalone web UI
- **PostgreSQL (`pgvector`)**, **Redis**, and **MinIO** (with automatic bucket initialization)
- **Optional ONLYOFFICE Document Server** for in-place Word, Excel, and PowerPoint editing

Every infrastructure dependency (PostgreSQL, Redis, S3/MinIO) can be disabled and pointed at your own managed services via `values.yaml`.

## Install

Kubernetes **1.26 or later** and Helm **3.12 or later**.

```sh
helm install wikihub oci://ghcr.io/quanblue/charts/wikihub \
  -n wikihub --create-namespace
```

To expose WikiHub via an Ingress with TLS:

```sh
helm install wikihub oci://ghcr.io/quanblue/charts/wikihub \
  -n wikihub --create-namespace \
  --set ingress.enabled=true \
  --set ingress.className=nginx \
  --set ingress.host=wiki.example.com \
  --set ingress.tls.enabled=true \
  --set ingress.tls.secretName=wikihub-tls
```

When `auth.secretKey` and `auth.adminPassword` are omitted, the chart generates strong random secrets on first install (and preserves them across `helm upgrade`). Inspect the generated admin password with:

```sh
kubectl -n wikihub get secret wikihub-secrets \
  -o jsonpath='{.data.WIKIHUB_ADMIN_PASSWORD}' | base64 -d && echo
```

## Upgrading from the `wiki-hub` chart

The chart was named `wiki-hub` up to 0.4.0. To upgrade a release installed from it, keep your release name and add `nameOverride=wiki-hub`. Without it, Kubernetes resources get new names and WikiHub starts with an empty database (the old volumes are kept, but not used):

```sh
helm upgrade wiki-hub oci://ghcr.io/quanblue/charts/wikihub \
  --version <new-version> -n wikihub -f values-prod.yaml \
  --set nameOverride=wiki-hub
```

## Using external PostgreSQL, Redis, or S3

Disable the bundled components and provide your own connection details:

```yaml
postgres:
  enabled: false
externalDatabase:
  host: pg.example.internal
  port: 5432
  user: wikihub
  password: change-me
  database: wikihub

redis:
  enabled: false
externalRedis:
  url: redis://:change-me@redis.example.internal:6379/0

minio:
  enabled: false
externalS3:
  endpointUrl: https://s3.amazonaws.com
  region: us-east-1
  bucket: wikihub-prod
  accessKeyId: AKIA...
  secretAccessKey: ...
  usePathStyle: false
```

## Main values

| Value | Default | Purpose |
|---|---|---|
| `image.tag` | `""` (`Chart.appVersion`) | Tag for backend and frontend images |
| `config.env` | `production` | Application mode (`development`, `test`, `production`) |
| `config.publicUrl` | `""` | External browser URL used in email links (derived from `ingress.host` if enabled) |
| `config.corsOrigins` | `http://localhost:3000` | Allowed CORS origins (derived from `ingress.host` when left at default) |
| `auth.existingSecret` | `""` | Pre-created Secret holding `WIKIHUB_SECRET_KEY`, `WIKIHUB_ADMIN_PASSWORD`, etc. |
| `auth.adminUsername` | `admin` | Bootstrap protected administrator username |
| `backend.replicaCount` | `1` | API server replicas |
| `worker.replicaCount` | `1` | `arq` background worker replicas |
| `frontend.replicaCount` | `1` | Next.js web replicas |
| `backups.persistence.enabled` | `true` | Shared `/backups` PVC for scheduled backups (`ReadWriteMany` recommended on multi-node clusters) |
| `postgres.enabled` | `true` | Deploy bundled PostgreSQL 16 with `pgvector` |
| `redis.enabled` | `true` | Deploy bundled Redis 7 |
| `minio.enabled` | `true` | Deploy bundled MinIO + bucket init Job |
| `onlyoffice.enabled` | `false` | Deploy bundled ONLYOFFICE Document Server |
| `ingress.enabled` | `false` | Create Kubernetes Ingress routing `/` to the frontend |

Every field is documented in [`values.yaml`](https://github.com/QuanBlue/wikihub/blob/master/deploy/helm/wikihub/values.yaml) and validated by [`values.schema.json`](https://github.com/QuanBlue/wikihub/blob/master/deploy/helm/wikihub/values.schema.json).

## Verify the chart

The Helm chart on GHCR and GitHub Releases is signed keyless with [Cosign](https://docs.sigstore.dev/):

```sh
cosign verify \
  --certificate-identity-regexp '^https://github\.com/QuanBlue/wikihub/\.github/workflows/chart\.yml@refs/(tags/v.*|heads/master)$' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  ghcr.io/quanblue/charts/wikihub:0.4.2
```

---

Open source, Apache-2.0.
