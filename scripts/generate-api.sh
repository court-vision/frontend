#!/usr/bin/env bash
# Writes the API's types, src/types/generated/api.ts, and a function for each of its routes,
# src/lib/generated/calls.ts, with typestry's generator (the devDependency).
#
#   bun run generate:api                from the backend's checkout beside this one, as its code is now.
#                                       BACKEND=<path> when it is somewhere else
#   bun run generate:api --published    from the newest that the backend's main has put in typestry
#
# The first is for a pull request that uses something its backend's adds: both are generated from the
# same code, so the types are there before either merges. CI runs the second on main, and type-checks the
# app against it (.github/workflows/frontend-tests.yml).
set -euo pipefail
cd "$(dirname "$0")/.."

published=https://raw.githubusercontent.com/court-vision/typestry/refs/heads/backend-api/main/schemas/backend-api.json
backend=${BACKEND:-../backend}
document=$(mktemp)
trap 'rm -f "$document"' EXIT

case "${1:-}" in
  --published)
    curl -fsSL --retry 3 "$published" -o "$document"
    ;;
  "")
    python=$backend/.venv/bin/python
    if [ ! -f "$backend/scripts/export_openapi.py" ]; then
      echo "No backend checkout at $backend. Set BACKEND to its path, or use --published." >&2
      exit 1
    fi
    [ -x "$python" ] || python=python3
    "$python" "$backend/scripts/export_openapi.py" > "$document"
    ;;
  *)
    echo "usage: bun run generate:api [--published]" >&2
    exit 2
    ;;
esac

PYTHONPATH=node_modules/typestry python3 -m gen types "$document" --service backend-api \
  --to src/types/generated/api.ts --calls src/lib/generated/calls.ts --caller @/lib/api
