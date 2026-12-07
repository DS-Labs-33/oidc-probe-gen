#!/bin/sh
set -eu

case "${POSTGRES_USER}" in
  ""|*[!A-Za-z0-9_]*)
    echo "POSTGRES_USER must contain only letters, digits, and underscores." >&2
    exit 1
    ;;
esac

psql --no-password --set ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" <<SQL
ALTER ROLE "$POSTGRES_USER"
  NOSUPERUSER
  NOCREATEDB
  NOCREATEROLE
  NOREPLICATION;
SQL
