"""Application configuration.

Every setting is sourced from the environment (prefix ``WIKIHUB_``) so that no
secret ever needs to live in the repository. A single cached ``Settings``
instance is exposed through :func:`get_settings`.
"""

from __future__ import annotations

import hashlib
import json
import secrets
from enum import StrEnum
from functools import lru_cache
from typing import Annotated, Literal
from urllib.parse import quote

from pydantic import AnyHttpUrl, BeforeValidator, Field, field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Environment(StrEnum):
    development = "development"
    test = "test"
    production = "production"


def _split_csv(value: object) -> object:
    """Parse a list setting written as CSV or as a JSON array.

    Both forms show up in the wild: ``a,b`` is what people type in a ``.env``
    file, ``["a","b"]`` is what Helm and CI systems tend to render.
    """
    if not isinstance(value, str):
        return value

    stripped = value.strip()
    if not stripped:
        return []
    if stripped.startswith("["):
        try:
            parsed = json.loads(stripped)
        except json.JSONDecodeError as exc:
            raise ValueError(f"Expected a JSON array or a comma-separated list: {exc}") from exc
        if not isinstance(parsed, list):  # pragma: no cover - JSON starting with "[" is a list
            raise ValueError("Expected a JSON array or a comma-separated list.")
        return [str(item).strip() for item in parsed]
    return [item.strip() for item in stripped.split(",") if item.strip()]


#: A list that may be written as a comma-separated string.
#:
#: ``NoDecode`` is essential: without it pydantic-settings tries to ``json.loads``
#: every list-typed environment variable *before* validators run, so a perfectly
#: reasonable ``WIKIHUB_CORS_ORIGINS=http://localhost:3000`` would abort startup.
CsvList = Annotated[list[str], NoDecode, BeforeValidator(_split_csv)]


#: Secrets that appear in this public repository, so they protect nothing.
_PUBLISHED_ONLYOFFICE_SECRETS = (
    "replace-before-production",
    "replace-this-onlyoffice-jwt-secret",
)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="WIKIHUB_",
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # --- general ----------------------------------------------------------
    env: Environment = Environment.development
    debug: bool = False
    site_name: str = "WikiHub"
    api_v1_prefix: str = "/api/v1"
    project_version: str = "0.3.18"

    # --- logging ----------------------------------------------------------
    log_level: str = "INFO"
    log_format: Literal["console", "json"] = "json"

    # --- security ---------------------------------------------------------
    secret_key: str = Field(default_factory=lambda: secrets.token_urlsafe(64))
    access_token_ttl_seconds: int = 43200
    refresh_token_ttl_seconds: int = 1_209_600
    jwt_algorithm: str = "HS256"
    cors_origins: CsvList = Field(default_factory=lambda: ["http://localhost:3000"])
    login_rate_limit: str = "10/minute"
    #: Reverse proxies whose ``X-Forwarded-For`` may be believed: addresses, CIDR
    #: ranges or host names (the compose files name the ``frontend`` service).
    #: Empty means the connecting address is always the client. Never list a range
    #: that ordinary clients connect from: they could then claim any address.
    trusted_proxies: CsvList = Field(default_factory=list)
    # --- AI assistant ---
    # The gateway itself (address, key, model) is managed in Administration > AI
    # assistant, not here. These only tune how hard WikiHub may lean on it.
    ai_timeout_seconds: float = 90.0
    #: Calls in flight at once, across every user of this process.
    ai_max_concurrency: int = 2
    #: Per-user ceiling on AI calls.
    ai_rate_limit: str = "60/hour"
    #: Translating a document takes many small calls, so it has an allowance of its own.
    ai_translate_rate_limit: str = "1500/hour"
    #: Characters of page text sent to the model in one call.
    ai_max_input_chars: int = 24000
    # --- self-hosted Ollama (optional embedding source, run by the controller) ---
    #: Where the Ollama container is reachable inside the compose network.
    ollama_url: str = "http://ollama:11434"
    #: The tiny sidecar that alone holds the Docker socket (see ``app/ollama_controller``).
    ollama_controller_url: str = "http://ollama-controller:8765"
    #: Embedding model WikiHub offers to download first (multilingual, 1024 dimensions).
    ollama_default_model: str = "bge-m3"
    #: Defaults for the Ollama container; each can be changed in the admin UI.
    ollama_memory_gb: float = 3.0
    #: Cores Ollama may use; 0 = all of them.
    ollama_cpus: int = 0
    ollama_keep_alive: str = "5m"
    #: Seconds one embedding request may take. A CPU-only Ollama needs far longer
    #: than a hosted API, and a request that times out is retried in smaller batches.
    ai_embedding_timeout_seconds: float = 180.0
    # --- semantic search ---
    #: Pages embedded per background pass (one pass a minute); bounds API spend.
    search_index_batch: int = 20
    #: Chunks of one page that get embedded; a very long page is cut here.
    search_max_chunks_per_page: int = 60
    #: Cosine similarity a passage must reach to count as a semantic match at all.
    #: Models differ a lot in scale (measured on real pages: bge-m3 scores unrelated
    #: Vietnamese pages 0.5+, OpenAI's small model around 0.1), so this is only a
    #: floor; what really cuts the noise is the margin below.
    search_semantic_min_similarity: float = 0.30
    #: A passage must also be within this of the *best* match for the query - "as
    #: good as the top hit", whatever the model's scale.
    search_semantic_margin: float = 0.10
    #: Seconds to wait for the query embedding before using keyword search alone.
    search_embed_timeout_seconds: float = 4.0
    # --- admin mail (public "contact an administrator" form) ---
    # Unauthenticated, and every accepted request sends one email per admin
    # mailbox, so it is throttled per client and again across all clients.
    contact_admin_rate_limit: str = "5/hour"
    contact_admin_global_rate_limit: str = "100/hour"
    #: Whether external/public read-only page share links are enabled system-wide.
    public_shares_enabled: bool = True
    #: Whether real-time user-to-user messaging is enabled system-wide.
    chat_enabled: bool = True
    #: Whether real-time collaborative page editing is enabled system-wide.
    collab_enabled: bool = True
    #: Where people reach WikiHub in a browser, e.g. ``https://wiki.example.com``
    #: (no trailing slash needed). Used for the links in emails - "Open the
    #: Inbox" and "Sign in". Blank leaves those links out rather than guessing.
    public_url: str = ""
    #: Fernet key (urlsafe base64, 32 bytes) protecting stored SMTP passwords.
    #: Blank derives one from ``secret_key``, which then must never change or
    #: every stored mailbox password becomes unreadable and must be re-entered.
    mail_encryption_key: str = ""
    #: Fernet key protecting the NAS passwords people save for their SMB
    #: connections. Blank derives one from ``secret_key`` (same caveat as above:
    #: rotating it means everyone re-enters their NAS password).
    nas_encryption_key: str = ""
    #: Ceiling for opening an SMB session to a NAS, per attempt.
    nas_connect_timeout_seconds: float = 10.0
    #: What the keys that encrypt each person's AI chat history in their browser are
    #: derived from. Blank uses ``secret_key``. Changing the one in use makes the
    #: saved chats unreadable until it is put back.
    chat_storage_key: str = ""
    #: Per-mailbox ceiling for one send. Kept well under the frontend proxy's
    #: request limit because the requester is waiting on the answer.
    mail_send_timeout_seconds: float = 8.0
    #: Per-mailbox ceiling for a connect-and-authenticate check.
    mail_verify_timeout_seconds: float = 15.0
    secure_cookies: bool = False
    auth_provider: Literal["local", "oidc"] = "local"

    # --- database ---------------------------------------------------------
    # The same three credentials the Postgres container itself reads at
    # initdb time (bare names, no WIKIHUB_ prefix - see docker-compose.yml),
    # so there is exactly one place to set them rather than two
    # representations (a DSN plus discrete values) that can drift apart. The
    # DSN itself is assembled from these in `database_url` below, never set
    # directly.
    postgres_user: str = Field(default="wikihub", validation_alias="POSTGRES_USER")
    postgres_password: str = Field(default="wikihub", validation_alias="POSTGRES_PASSWORD")
    postgres_db: str = Field(default="wikihub", validation_alias="POSTGRES_DB")
    # Only meaningful outside the default docker compose network, where
    # Postgres is always reachable as the "postgres" service on its
    # standard port.
    postgres_host: str = Field(default="postgres", validation_alias="POSTGRES_HOST")
    postgres_port: int = Field(default=5432, validation_alias="POSTGRES_PORT")
    db_pool_size: int = 10
    db_max_overflow: int = 20
    db_echo: bool = False

    # --- redis ------------------------------------------------------------
    redis_url: str = "redis://localhost:6379/0"

    # --- object storage ---------------------------------------------------
    s3_endpoint_url: AnyHttpUrl | None = None
    s3_public_endpoint_url: AnyHttpUrl | None = None
    s3_region: str = "us-east-1"
    s3_bucket: str = "wikihub"
    s3_access_key_id: str = ""
    s3_secret_access_key: str = ""
    s3_use_path_style: bool = True
    s3_presign_ttl_seconds: int = 300

    # --- scheduled backups ------------------------------------------------
    # This is a directory *inside* the backend/worker containers. Deployments
    # bind-mount the chosen host partition here; it is never editable from the
    # web UI so an administrator cannot make the service write arbitrary paths.
    automated_backup_directory: str = ""

    # --- page export (headless-browser render) -----------------------------
    #: Where the backend's headless browser reaches the frontend to render the
    #: chrome-less /print route. Defaults to the compose service name; a
    #: non-compose deployment must override this to wherever the frontend is
    #: reachable from the backend process.
    frontend_internal_url: str = "http://frontend:3000"
    #: How long a minted export token stays valid. Short: it is a bearer
    #: capability for one page, not a session.
    export_token_ttl_seconds: int = 300
    export_render_timeout_seconds: int = 120
    export_max_concurrent_renders: int = 2
    #: Attachments are inlined as data: URIs into the export snapshot. Caps
    #: keep one huge attachment (or many) from ballooning the export or
    #: stalling the render; anything over the cap becomes a plain link instead.
    export_max_inline_asset_bytes: int = 50 * 1024 * 1024
    export_max_inline_total_bytes: int = 150 * 1024 * 1024
    pandoc_binary: str = "pandoc"

    # --- ONLYOFFICE document editing --------------------------------------
    # The browser loads the editor bundle directly from the document server,
    # while the document server itself reaches WikiHub through this internal
    # URL to download attachments and deliver completed files.  Keeping those
    # addresses separate makes the integration work both in compose and
    # behind a production reverse proxy.
    onlyoffice_enabled: bool = False
    #: How the document server reaches WikiHub.
    onlyoffice_backend_url: str = ""
    #: How WikiHub reaches the document server. Saved documents are always
    #: fetched from this address: the server advertises download links built
    #: from the address the *browser* uses, which the backend cannot resolve.
    onlyoffice_internal_url: str = ""
    onlyoffice_jwt_secret: str = ""
    onlyoffice_token_ttl_seconds: int = 86_400

    # --- document import (Word / PDF / HTML / Markdown -> a wiki page) ------
    #: Conversion is a subprocess (pandoc) or a CPU-bound thread (PyMuPDF), and
    #: either can be handed a pathological file. This is the ceiling per file -
    #: deliberately far above the export render timeout, because a 400-page
    #: .docx with hundreds of embedded images is slow but legitimate.
    document_import_convert_timeout_seconds: int = 300
    #: What one document is allowed to unpack into. A .docx/.odt/.epub is a zip,
    #: so these are the zip-bomb ceiling: the extraction walk aborts the file
    #: the moment either is exceeded, rather than filling the worker's disk.
    document_import_max_media_bytes: int = 100 * 1024 * 1024
    document_import_max_media_count: int = 300
    #: Refuse absurd PDFs outright instead of grinding through them for minutes.
    document_import_max_pdf_pages: int = 2000

    # --- uploads ----------------------------------------------------------
    max_upload_size_mb: int = 50
    max_import_size_mb: int = 1024
    #: Default attachment allowlist. Overridable at runtime from the admin UI
    #: (see app/services/site_settings.py); this is the fallback.
    #: SVG is deliberately absent - it executes script when served inline.
    attachment_allowed_types: CsvList = Field(default_factory=lambda: ["*"])

    # --- bootstrap admin --------------------------------------------------
    # Seeded once by `python -m scripts.seed` as a *protected* account: it can
    # never be renamed, deactivated, deleted, or have its password changed
    # through the API, so an operator always has a way back in.
    admin_username: str = "admin"
    admin_email: str = "admin@wikihub.local"
    admin_password: str = "admin123"  # noqa: S105 - dev default, overridden by env
    admin_full_name: str = "WikiHub Administrator"

    # --- derived ----------------------------------------------------------
    @property
    def is_production(self) -> bool:
        return self.env is Environment.production

    @property
    def max_upload_size_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024

    @property
    def max_import_size_bytes(self) -> int:
        return self.max_import_size_mb * 1024 * 1024

    @property
    def database_url(self) -> str:
        """Assembled from postgres_user/password/host/port/db above.

        User, password, and db are percent-encoded so a password containing
        `@`, `:`, or `/` still produces a valid DSN.
        """
        user = quote(self.postgres_user, safe="")
        password = quote(self.postgres_password, safe="")
        db = quote(self.postgres_db, safe="")
        return (
            f"postgresql+asyncpg://{user}:{password}@{self.postgres_host}:{self.postgres_port}/{db}"
        )

    @property
    def sync_database_url(self) -> str:
        """psycopg-style URL, used by Alembic's synchronous tooling if needed."""
        return self.database_url.replace("+asyncpg", "")

    @field_validator("redis_url")
    @classmethod
    def _validate_redis_url(cls, value: str) -> str:
        if not value.startswith(("redis://", "rediss://", "unix://")):
            raise ValueError("WIKIHUB_REDIS_URL must be a redis:// or rediss:// URL")
        return value

    @field_validator("frontend_internal_url")
    @classmethod
    def _validate_frontend_internal_url(cls, value: str) -> str:
        if not value.startswith(("http://", "https://")):
            raise ValueError("WIKIHUB_FRONTEND_INTERNAL_URL must be an http:// or https:// URL")
        return value.rstrip("/")

    @field_validator("onlyoffice_backend_url", "onlyoffice_internal_url")
    @classmethod
    def _validate_optional_http_url(cls, value: str) -> str:
        value = value.strip().rstrip("/")
        if value and not value.startswith(("http://", "https://")):
            raise ValueError("ONLYOFFICE URLs must start with http:// or https://")
        return value

    @model_validator(mode="after")
    def _harden_production(self) -> Settings:
        if self.env is not Environment.production and "secret_key" not in self.model_fields_set:
            # Keep dev/staging multi-container secrets consistent across
            # backend, worker, and ollama-controller when WIKIHUB_SECRET_KEY
            # is omitted from .env.
            self.secret_key = hashlib.sha256(
                f"wikihub-fallback-secret:{self.postgres_user}:{self.postgres_password}:{self.postgres_db}".encode()
            ).hexdigest()
        if self.onlyoffice_enabled:
            if not self.onlyoffice_backend_url or not self.onlyoffice_internal_url:
                raise ValueError(
                    "WIKIHUB_ONLYOFFICE_BACKEND_URL and WIKIHUB_ONLYOFFICE_INTERNAL_URL "
                    "must be set when ONLYOFFICE editing is enabled"
                )
            if len(self.onlyoffice_jwt_secret) < 32:
                raise ValueError(
                    "WIKIHUB_ONLYOFFICE_JWT_SECRET must be a random value of at least 32 characters"
                )
        self.chat_storage_key = self.chat_storage_key.strip()
        if self.chat_storage_key and len(self.chat_storage_key) < 32:
            raise ValueError("WIKIHUB_CHAT_STORAGE_KEY must be blank or at least 32 characters")
        if self.env is Environment.production:
            weak = not self.secret_key or "change-me" in self.secret_key.lower()
            if weak or len(self.secret_key) < 32:
                raise ValueError(
                    "WIKIHUB_SECRET_KEY must be set to a strong random value in production"
                )
            # The bootstrap admin password cannot be rotated through the API by
            # design, so shipping the well-known default into production would
            # leave a permanent known credential. Fail closed instead.
            if self.admin_password == "admin123":  # noqa: S105 - the documented default
                raise ValueError(
                    "WIKIHUB_ADMIN_PASSWORD must be changed from the default "
                    "'admin123' in production"
                )
            if self.onlyoffice_enabled and any(
                marker in self.onlyoffice_jwt_secret for marker in _PUBLISHED_ONLYOFFICE_SECRETS
            ):
                raise ValueError(
                    "WIKIHUB_ONLYOFFICE_JWT_SECRET is still the published example value; "
                    "set a random one in production"
                )
            # Object storage is reachable from browsers, so its published example
            # password would hand every attachment to anyone who can connect.
            if self.s3_secret_access_key == "wikihub_minio_password":  # noqa: S105
                raise ValueError(
                    "WIKIHUB_S3_SECRET_ACCESS_KEY (and MINIO_ROOT_PASSWORD) must be changed "
                    "from the published example value in production"
                )
            self.debug = False
        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
