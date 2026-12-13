#!/usr/bin/env bash
# Prueba capa3d.sql (y tests/sql/extras2.sql) en un Postgres 16 desechable, en un puerto libre y en un directorio temporal.
# No toca ninguna base real. Uso: scripts/probar-sql.sh   (necesita initdb/pg_ctl/psql de Postgres 16 en el PATH)
set -euo pipefail
cd "$(dirname "$0")/.."
PGBIN=${PGBIN:-/opt/homebrew/opt/postgresql@16/bin}; export PATH="$PGBIN:$PATH"
D=$(mktemp -d); P=$(python3 -c "import socket;s=socket.socket();s.bind(('',0));print(s.getsockname()[1])")
SOCK=$(mktemp -d /tmp/pgs.XXXXXX)
trap 'pg_ctl -D "$D/db" stop -m immediate >/dev/null 2>&1 || true; rm -rf "$D" "$SOCK"' EXIT
initdb -D "$D/db" -U postgres >/dev/null
pg_ctl -D "$D/db" -o "-p $P -k $SOCK -c listen_addresses=''" -l "$D/log" -w start >/dev/null
q() { psql -h "$SOCK" -p "$P" -U postgres -d "$DB" -v ON_ERROR_STOP=1 -q "$@"; }
DB=postgres; q -c "create database prueba" -c "create role anon nologin" -c "create role authenticated nologin"
DB=prueba; q -c "create schema extensions" -c "create extension pgcrypto schema extensions"
q -f supabase/capa3d.sql >/dev/null 2>"$D/err" || { cat "$D/err"; exit 1; }
q -f supabase/capa3d.sql >/dev/null 2>&1 && echo "capa3d.sql: se aplica dos veces sin error"
q -f supabase/migracion-extras2.sql >/dev/null 2>&1 && echo "migracion-extras2.sql: idempotente sobre el esquema completo"
q -f tests/sql/extras2.sql
