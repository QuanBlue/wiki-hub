#!/bin/sh
# =============================================================================
# WikiHub frontend start-up: fill in build-time placeholders, then run the CMD.
#
# Next.js evaluates NEXT_PUBLIC_* and rewrites() destination URLs at build time,
# so an image built once in CI cannot know the ONLYOFFICE Document Server URL or
# the Kubernetes backend Service name on whichever server it is later deployed
# to. This script replaces those values in the compiled server bundle before the
# server starts.
#
# An image built without those placeholders (or running in standard Compose
# where the backend service is named `backend`) leaves them untouched.
# =============================================================================
set -eu

replace_runtime_url() {
  var_name="$1"
  needle="$2"
  value="$3"
  allow_empty="$4"

  if [ -z "$value" ] && [ "$allow_empty" != "true" ]; then
    return 0
  fi
  if [ "$value" = "$needle" ]; then
    return 0
  fi

  # The value is spliced into JavaScript string literals and a sed expression,
  # so anything that could end either early is refused rather than escaped.
  case "$value" in
    *[!A-Za-z0-9._~:/?#@%+=,\;-]*)
      echo "wikihub-entrypoint: $var_name may only contain URL characters (letters, digits and . _ ~ : / ? # @ % + = , ; -)" >&2
      exit 1
      ;;
  esac

  if grep -rqF "$needle" .next server.js 2>/dev/null; then
    grep -rlZF "$needle" .next server.js | xargs -0 sed -i "s|$needle|$value|g"
  fi
}

replace_runtime_url \
  "NEXT_PUBLIC_ONLYOFFICE_DOCUMENT_SERVER_URL" \
  "__WIKIHUB_RUNTIME_NEXT_PUBLIC_ONLYOFFICE_DOCUMENT_SERVER_URL__" \
  "${NEXT_PUBLIC_ONLYOFFICE_DOCUMENT_SERVER_URL:-}" \
  "true"

replace_runtime_url \
  "API_INTERNAL_BASE_URL" \
  "http://backend:8000" \
  "${API_INTERNAL_BASE_URL:-}" \
  "false"

exec "$@"
