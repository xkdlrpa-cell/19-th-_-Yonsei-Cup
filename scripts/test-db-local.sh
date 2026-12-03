#!/usr/bin/env bash
# 로컬 PostgreSQL에 Supabase 흉내 + 마이그레이션 + 19회 데이터를 올리고 대회별 권한(RLS)을 점검한다.
# 실제 Supabase는 건드리지 않는다. 필요: psql, 비어 있는 PostgreSQL (PGHOST/PGPORT/PGUSER로 지정)
# 실행: PGHOST=/tmp/pg PGPORT=5499 PGUSER=postgres bash scripts/test-db-local.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB=yonsei_rls_test
export PGOPTIONS='-c client_min_messages=warning'
P="psql -X -q -v ON_ERROR_STOP=1"
$P -d postgres -c "drop database if exists $DB" -c "create database $DB"
$P -d $DB -c "do \$\$ begin create role anon nologin; exception when duplicate_object then null; end \$\$;" \
          -c "do \$\$ begin create role authenticated nologin; exception when duplicate_object then null; end \$\$;"
grep -v '^create role' tests/db/supabase_shim.sql | $P -d $DB
for f in supabase/migrations/*.sql; do $P -d $DB -f "$f"; done
$P -d $DB -f supabase/seed_19.sql
$P -d $DB -f supabase/test_tournament.sql
PGOPTIONS="-c client_min_messages=notice" $P -t -d $DB -f tests/db/rls_multi_tournament.sql -f tests/db/match_input.sql -f tests/db/corrections.sql 2>&1 | sed "s/^psql:[^ ]* NOTICE:  /  /" | grep -v "^ *$"
$P -d postgres -c "drop database $DB"
