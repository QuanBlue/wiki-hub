# Configuration

> Environment variables (`WIKIHUB_*`), Helm chart values, and production hardening requirements.

**On this page:** [Core & Security](#core--security) · [Database, Redis & Object Storage](#database-redis--object-storage) · [Page Export & ONLYOFFICE](#page-export--onlyoffice) · [AI & Semantic Search Tuning](#ai--semantic-search-tuning) · [Helm Values Reference](#helm-values-reference)

All backend configuration is validated at startup by `backend/app/core/config.py` using Pydantic `BaseSettings`.

## Core & Security

| Variable | Default | Notes |
|---|---|---|
| `WIKIHUB_ENV` | `development` | `development`, `test`, or `production` |
| `WIKIHUB_SITE_NAME` | `WikiHub` | Fallback site name before DB settings override |
| `WIKIHUB_SECRET_KEY` | *(random in dev)* | **Required in production** (>= 32 chars, must not contain `change-me`). Must match between `backend` and `worker` |
| `WIKIHUB_MAIL_ENCRYPTION_KEY` | `""` | Optional Fernet key for SMTP mailbox passwords (derived from `SECRET_KEY` if blank) |
| `WIKIHUB_CHAT_STORAGE_KEY` | `""` | Optional key (>= 32 chars) for encrypting AI chat history in user browsers |
| `WIKIHUB_PUBLIC_URL` | `""` | External URL (e.g. `https://wiki.example.com`) used for links inside admin emails |
| `WIKIHUB_CORS_ORIGINS` | `http://localhost:3000` | Comma-separated or JSON array of allowed origins |
| `WIKIHUB_ADMIN_USERNAME` | `admin` | Protected bootstrap administrator username |
| `WIKIHUB_ADMIN_PASSWORD` | `admin123` | **Must be changed in production** (`WIKIHUB_ENV=production` rejects `admin123`) |
| `WIKIHUB_ADMIN_EMAIL` | `admin@wikihub.local` | Bootstrap admin email |
| `WIKIHUB_ADMIN_FULL_NAME` | `WikiHub Administrator` | Bootstrap admin display name |
| `WIKIHUB_PUBLIC_SHARES_ENABLED` | `true` | Enable external read-only public share links system-wide |
| `WIKIHUB_CHAT_ENABLED` | `true` | Enable real-time user-to-user messaging system-wide |
| `WIKIHUB_COLLAB_ENABLED` | `true` | Enable real-time multi-user collaborative page editing (Yjs CRDT) system-wide |

## Database, Redis & Object Storage

| Variable | Default | Notes |
|---|---|---|
| `POSTGRES_USER` | `wikihub` | Database username |
| `POSTGRES_PASSWORD` | `wikihub` | Database password (percent-encoded into DSN automatically) |
| `POSTGRES_DB` | `wikihub` | Database name |
| `POSTGRES_HOST` | `postgres` | Database host |
| `POSTGRES_PORT` | `5432` | Database port |
| `WIKIHUB_REDIS_URL` | `redis://localhost:6379/0` | `redis://` or `rediss://` DSN for `arq`, rate limits, collaborative editing WebSocket pub/sub, real-time chat SSE pub/sub, and presence |
| `WIKIHUB_S3_ENDPOINT_URL` | `None` | S3/MinIO internal endpoint (e.g. `http://minio:9000`) |
| `WIKIHUB_S3_PUBLIC_ENDPOINT_URL` | `None` | Optional public S3 endpoint for direct browser links |
| `WIKIHUB_S3_REGION` | `us-east-1` | S3 region |
| `WIKIHUB_S3_BUCKET` | `wikihub` | Bucket name |
| `WIKIHUB_S3_ACCESS_KEY_ID` | `""` | Storage access key |
| `WIKIHUB_S3_SECRET_ACCESS_KEY` | `""` | Storage secret key |
| `WIKIHUB_S3_USE_PATH_STYLE` | `true` | `true` for MinIO, `false` for virtual-hosted AWS S3 |
| `WIKIHUB_AUTOMATED_BACKUP_DIRECTORY` | `""` | Container directory for scheduled backups (`/backups` in Compose/Helm) |

## Page Export & ONLYOFFICE

| Variable | Default | Notes |
|---|---|---|
| `WIKIHUB_FRONTEND_INTERNAL_URL` | `http://frontend:3000` | URL headless Chromium visits for `/print` PDF/Word exports |
| `API_INTERNAL_BASE_URL` | `http://backend:8000` | Frontend HTTP + WebSocket proxy destination (`scripts/ws-proxy-server.mjs`) for `/api/v1/*` |
| `NEXT_PUBLIC_ONLYOFFICE_DOCUMENT_SERVER_URL` | `http://localhost:8080` | Browser-reachable ONLYOFFICE URL (substituted at frontend container start) |
| `WIKIHUB_ONLYOFFICE_ENABLED` | `false` | Enable ONLYOFFICE Document Server integration |
| `WIKIHUB_ONLYOFFICE_BACKEND_URL` | `""` | URL ONLYOFFICE uses to reach WikiHub backend |
| `WIKIHUB_ONLYOFFICE_INTERNAL_URL` | `""` | URL WikiHub backend uses to fetch saved files from ONLYOFFICE |
| `WIKIHUB_ONLYOFFICE_JWT_SECRET` | `""` | Shared JWT secret (>= 32 chars when ONLYOFFICE is enabled) |

## AI & Semantic Search Tuning

AI providers, models, and web search keys are configured dynamically in **Administration → AI assistant**. Environment variables only tune concurrency, timeouts, and thresholds:

| Variable | Default | Purpose |
|---|---|---|
| `WIKIHUB_AI_TIMEOUT_SECONDS` | `90.0` | Timeout per chat completion request |
| `WIKIHUB_AI_MAX_CONCURRENCY` | `2` | Maximum concurrent AI calls per worker/API process |
| `WIKIHUB_AI_RATE_LIMIT` | `60/hour` | Per-user AI request limit |
| `WIKIHUB_AI_TRANSLATE_RATE_LIMIT` | `1500/hour` | Per-user limit for batch import translation |
| `WIKIHUB_SEARCH_INDEX_BATCH` | `20` | Pages embedded per minute by `index_search_pages` |
| `WIKIHUB_SEARCH_SEMANTIC_MIN_SIMILARITY` | `0.30` | Cosine similarity floor for vector matches |

## Helm Values Reference

All Helm chart values are documented in [`deploy/helm/wiki-hub/values.yaml`](https://github.com/QuanBlue/wiki-hub/blob/master/deploy/helm/wiki-hub/values.yaml) and validated by [`values.schema.json`](https://github.com/QuanBlue/wiki-hub/blob/master/deploy/helm/wiki-hub/values.schema.json).

Key sections:
- `image`: repository overrides, `tag` (defaults to `Chart.appVersion`), `pullPolicy`, `imagePullSecrets`
- `auth`: `existingSecret` or inline `secretKey` / `adminPassword`
- `backend`, `worker`, `frontend`, `migrate`: replicas, `shmSize` (512Mi default for Chromium), resources
- `postgres` / `externalDatabase`, `redis` / `externalRedis`, `minio` / `externalS3`, `onlyoffice`, `ingress`

---

<div align="center">

[← Installation](Installation) &nbsp;|&nbsp; [AI Assistant and RAG →](AI-Assistant-and-RAG)

</div>
