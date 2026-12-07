#!/usr/bin/env bash
# Loopback-only source preview.
set -euo pipefail
cd "$(dirname "$0")/../src/pages"
exec python3 -m http.server "${1:-4173}" --bind 127.0.0.1