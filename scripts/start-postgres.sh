#!/usr/bin/env bash
# Helper: start a local Postgres for development.
#
# Tries Docker Compose first. If Docker is not available, prints
# instructions for installing Postgres manually.
set -euo pipefail

cd "$(dirname "$0")/.."

if command -v docker >/dev/null 2>&1; then
  echo "→ Starting Postgres via Docker Compose…"
  docker compose up -d postgres
  echo "→ Waiting for Postgres to be ready…"
  for i in $(seq 1 30); do
    if docker compose exec -T postgres pg_isready -U glm_command >/dev/null 2>&1; then
      echo "✓ Postgres is ready on localhost:5432"
      echo "  DATABASE_URL=postgres://glm_command:glm_command@localhost:5432/glm_command"
      exit 0
    fi
    sleep 1
  done
  echo "✗ Postgres did not become ready in 30s"
  exit 1
else
  echo "Docker is not available. Install Postgres manually:"
  echo ""
  echo "  macOS:  brew install postgresql@17 && brew services start postgresql@17"
  echo "  Ubuntu: sudo apt install postgresql-17"
  echo "  Or use a hosted instance (Neon, Supabase, etc.)"
  echo ""
  echo "Then create the database:"
  echo "  createdb glm_command"
  echo ""
  echo "And set DATABASE_URL in .env"
  exit 1
fi
