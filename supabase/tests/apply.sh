#!/bin/bash
# Applica stub + migrazioni a un PostgreSQL locale (solo test).
P="psql -h /tmp -U postgres -v ON_ERROR_STOP=1 -q"
cd "$(dirname "$0")/.."
$P -c "drop database if exists convivo" -c "create database convivo" >/dev/null 2>&1
for f in tests/00_local_supabase_stub.sql migrations/*.sql; do
  echo "== $f"; $P -d convivo -f "$f" 2>&1 | grep -v -E "wal_level|logical" || true
  [ ${PIPESTATUS[0]} -ne 0 ] && exit 1
done
echo OK
