#!/usr/bin/env bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -f "$SCRIPT_DIR/compose.backend.yaml" ]; then
  PROJECT_DIR="$SCRIPT_DIR"
elif [ -f "$SCRIPT_DIR/../compose.backend.yaml" ]; then
  PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
else
  PROJECT_DIR="$(pwd)"
fi
cd "$PROJECT_DIR"

echo "=== [1/4] Pulling latest code from Git ==="
git pull origin master

echo "=== [2/4] Verifying environment credentials ==="
# Restore from .env_backup if untracking temporarily removed files
if [ -d .env_backup ]; then
  [ -f .env ] || cp .env_backup/root.env .env
  [ -f admin/.env ] || cp .env_backup/admin.env admin/.env
  [ -f backend/.env ] || cp .env_backup/backend.env backend/.env
  [ -f database/.env ] || cp .env_backup/database.env database/.env
  [ -f storefront/.env ] || cp .env_backup/storefront.env storefront/.env
fi

# Ensure all environment files exist
MISSING=0
for f in .env admin/.env backend/.env database/.env storefront/.env; do
  if [ ! -f "$f" ]; then
    echo "ERROR: Missing required environment file: $f"
    MISSING=1
  fi
done

if [ "$MISSING" -eq 1 ]; then
  echo "Aborting deployment due to missing environment files."
  exit 1
fi

# Enforce secure file permissions
chmod 600 .env admin/.env backend/.env database/.env storefront/.env 2>/dev/null || true
if [ -d .secrets ]; then
  chmod 700 .secrets
  chmod 600 .secrets/* 2>/dev/null || true
fi

echo "=== [3/4] Building and launching Docker containers ==="
docker compose \
  -f compose.backend.yaml \
  -f compose.frontends.yaml \
  -f compose.tunnel.yaml up -d --build

echo "=== [4/4] Container Health & Status ==="
docker compose \
  -f compose.backend.yaml \
  -f compose.frontends.yaml \
  -f compose.tunnel.yaml ps

echo "Deployment complete!"
