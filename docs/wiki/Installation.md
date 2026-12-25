# Installation

> Deploy WikiHub to production using prebuilt Docker images or the official Kubernetes Helm chart.

**On this page:** [Prebuilt Docker Images (GHCR)](#prebuilt-docker-images-ghcr) · [Kubernetes Helm Chart (Artifact Hub)](#kubernetes-helm-chart-artifact-hub) · [Using External PostgreSQL, Redis & S3](#using-external-postgresql-redis--s3) · [Upgrading & Uninstalling](#upgrading--uninstalling) · [Verify Artifacts](#verify-artifacts)

## Prebuilt Docker Images (GHCR)

`linux/amd64` images are published to GHCR for both services:

- `ghcr.io/quanblue/wikihub-backend` (API server + WebSockets + `arq` worker + Alembic migrations)
- `ghcr.io/quanblue/wikihub-frontend` (Next.js standalone server + zero-dependency HTTP/WebSocket proxy `scripts/ws-proxy-server.mjs`)

| Tag | Meaning |
|---|---|
| `0.4.0` / `latest` | Published on `vX.Y.Z` release tags (`latest` updates on stable releases only) |
| `edge` / `sha-<short>` | Follows `master` commits (`edge` moves with the branch tip) |

On a server without a source checkout, download [`docker-compose.release.yml`](https://github.com/QuanBlue/wikihub/blob/master/docker-compose.release.yml) and [`.env.example`](https://github.com/QuanBlue/wikihub/blob/master/.env.example) (also attached to every [GitHub Release](https://github.com/QuanBlue/wikihub/releases)):

```bash
cp .env.example .env
# Edit .env:
#   WIKIHUB_ENV=production
#   WIKIHUB_SECRET_KEY=<64+ char random string>
#   WIKIHUB_ADMIN_PASSWORD=<strong password>
#   POSTGRES_PASSWORD=<strong password>
#   MINIO_ROOT_PASSWORD=<strong password>, the same in WIKIHUB_S3_SECRET_ACCESS_KEY
#   WIKIHUB_ONLYOFFICE_JWT_SECRET=<48+ char random string>
#   WIKIHUB_CORS_ORIGINS=https://wiki.example.com
#   WIKIHUB_PUBLIC_URL=https://wiki.example.com
#   WIKIHUB_IMAGE_TAG=0.4.0   # `latest` follows the latest stable release; `edge` follows master

docker compose -f docker-compose.release.yml pull
docker compose -f docker-compose.release.yml up -d
```

The `migrate` one-shot container runs `alembic upgrade head && python -m scripts.seed` on every `up` before `backend` and `worker` start.

## Kubernetes Helm Chart (Artifact Hub)

WikiHub's Helm chart is published as an OCI artifact to GHCR and indexed on [Artifact Hub](https://artifacthub.io/packages/helm/wiki-hub/wiki-hub).

### Default self-contained install

Installs Backend, Worker, Migrate Job, Frontend, PostgreSQL 16 (`pgvector`), Redis 7, and MinIO:

```bash
helm install wikihub oci://ghcr.io/quanblue/charts/wikihub \
  --version 0.4.0 \
  -n wikihub --create-namespace
```

### Behind an Ingress with TLS

```bash
helm install wikihub oci://ghcr.io/quanblue/charts/wikihub \
  --version 0.4.0 \
  -n wikihub --create-namespace \
  --set ingress.enabled=true \
  --set ingress.className=nginx \
  --set ingress.host=wiki.example.com \
  --set ingress.tls.enabled=true \
  --set ingress.tls.secretName=wikihub-tls
```

When `auth.secretKey` and `auth.adminPassword` are omitted, the chart generates strong random credentials in `<release>-secrets` and preserves them across upgrades. The bundled Ingress template routes `/api/v1` directly to the backend service for collaborative editing WebSockets and chat SSE streams.

To enable ONLYOFFICE document editing in Kubernetes:

```bash
--set onlyoffice.enabled=true \
--set onlyoffice.publicUrl=https://office.example.com
```

## Using External PostgreSQL, Redis & S3

In production clusters you can disable any bundled dependency and connect your managed database, Redis, or S3-compatible bucket:

```yaml
# values-prod.yaml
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

backups:
  persistence:
    accessMode: ReadWriteMany
```

> [!NOTE]
> External PostgreSQL must support the `vector` (`pgvector`) and `unaccent` extensions if you enable Semantic Search and full-text indexing.

## Upgrading & Uninstalling

```bash
# Upgrade Helm release
helm upgrade wikihub oci://ghcr.io/quanblue/charts/wikihub \
  --version <new-version> -n wikihub -f values-prod.yaml

# Uninstall (PVCs are retained by Kubernetes default reclaim policy unless deleted)
helm uninstall wikihub -n wikihub
```

### Upgrading from the `wiki-hub` chart

The chart was named `wiki-hub` up to 0.4.0. To upgrade a release installed from it, keep your release name and add `nameOverride=wiki-hub`. Without it, Kubernetes resources get new names and WikiHub starts with an empty database (the old volumes are kept, but not used):

```bash
helm upgrade wiki-hub oci://ghcr.io/quanblue/charts/wikihub \
  --version <new-version> -n wikihub -f values-prod.yaml \
  --set nameOverride=wiki-hub
```

## Verify Artifacts

The Helm chart pushed to GHCR and attached to GitHub Releases is signed keyless with Cosign:

```bash
cosign verify \
  --certificate-identity-regexp '^https://github\.com/QuanBlue/wikihub/\.github/workflows/chart\.yml@refs/(tags/v.*|heads/master)$' \
  --certificate-oidc-issuer https://token.actions.githubusercontent.com \
  ghcr.io/quanblue/charts/wikihub:0.4.0
```

---

<div align="center">

[← Getting Started](Getting-Started) &nbsp;|&nbsp; [Configuration →](Configuration)

</div>
