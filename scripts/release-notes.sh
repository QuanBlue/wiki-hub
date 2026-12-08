#!/usr/bin/env bash
# Prints the release notes of a version: its section of CHANGELOG.md (without the heading).
# Fails when the section is missing or empty, or when the Helm chart is not at that version,
# so that a tag cannot publish a release that disagrees with the repository.
#
#   scripts/release-notes.sh 0.1.0
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
version="${1:?usage: scripts/release-notes.sh <version, without the v>}"
chart="$root/deploy/helm/wiki-hub/Chart.yaml"

for key in version appVersion; do
  have="$(sed -n "s/^$key: *\"\\{0,1\\}\\([^\" ]*\\)\"\\{0,1\\} *$/\\1/p" "$chart")"
  if [ "$have" != "$version" ]; then
    echo "error: $key of deploy/helm/wiki-hub/Chart.yaml is '$have', the release is '$version'" >&2
    exit 1
  fi
done

notes="$(awk -v head="## [$version]" '
  index($0, head) == 1 { on = 1; next }
  on && (/^## / || /^\[[^]]*\]: /) { exit }
  on { print }
' "$root/CHANGELOG.md" | sed -e '/./,$!d')"
if [ -z "$notes" ]; then
  echo "error: CHANGELOG.md has no '## [$version]' section with text" >&2
  exit 1
fi
printf '%s\n' "$notes"
