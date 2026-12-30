#!/usr/bin/env bash
# Writes the API's types, packages/core/src/types/generated/api.ts, and a function for each of its routes,
# packages/core/src/lib/generated/calls.ts, with typestry's generator (the devDependency). And the table of sports the
# API answers `GET /v1/sports` with, packages/core/src/lib/generated/sports.ts: a league's slots, positions and stats by
# its `sport`, named once in cv-core.
#
#   bun run generate:api                from the backend's checkout beside this one, as its code is now.
#                                       BACKEND=<path> when it is somewhere else
#   bun run generate:api --published    from the newest that the backend's main has put in typestry
#
# The first is for a pull request that uses something its backend's adds: both are generated from the
# same code, so the types are there before either merges. CI runs the second on main, and type-checks the
# app against it (.github/workflows/frontend-tests.yml). What is published has shapes and no values, so
# there the table of sports stays as it was committed, and is type-checked with the rest.
set -euo pipefail
cd "$(dirname "$0")/.."

backend=${BACKEND:-../backend}
document=$(mktemp)
trap 'rm -f "$document"' EXIT

case "${1:-}" in
  --published)
    # By its commit: asked for by the branch's name, GitHub may answer with what it held five minutes ago
    commit=$(git ls-remote https://github.com/court-vision/typestry refs/heads/backend-api/main | cut -f1)
    curl -fsSL --retry 3 "https://raw.githubusercontent.com/court-vision/typestry/$commit/schemas/backend-api.json" -o "$document"
    ;;
  "")
    python=$backend/.venv/bin/python
    if [ ! -f "$backend/scripts/export_openapi.py" ]; then
      echo "No backend checkout at $backend. Set BACKEND to its path, or use --published." >&2
      exit 1
    fi
    [ -x "$python" ] || python=python3
    "$python" "$backend/scripts/export_openapi.py" > "$document"
    "$python" -m cv_core.sports | python3 scripts/write-sports.py > packages/core/src/lib/generated/sports.ts.new
    mv packages/core/src/lib/generated/sports.ts.new packages/core/src/lib/generated/sports.ts
    ;;
  *)
    echo "usage: bun run generate:api [--published]" >&2
    exit 2
    ;;
esac

PYTHONPATH=node_modules/typestry python3 -m gen types "$document" --service backend-api \
  --to packages/core/src/types/generated/api.ts --calls packages/core/src/lib/generated/calls.ts --caller @cv/core/lib/api
