#!/bin/sh
set -eu
export PGPASSWORD="${POSTGRES_PASSWORD:?POSTGRES_PASSWORD is required}"
DB="${POSTGRES_DB:-campusasset_local}"
HOST="${POSTGRES_HOST:-db}"
psql -v ON_ERROR_STOP=1 -h "$HOST" -U postgres -d "$DB" -v app_password="${LOCAL_APP_PASSWORD:?LOCAL_APP_PASSWORD is required}" <<'SQL'
select 'create role anon nologin' where not exists (select 1 from pg_roles where rolname='anon') \gexec
select 'create role authenticated nologin' where not exists (select 1 from pg_roles where rolname='authenticated') \gexec
select 'create role service_role nologin' where not exists (select 1 from pg_roles where rolname='service_role') \gexec
create schema if not exists auth;
alter role postgres in database campusasset_local set search_path = auth, public;
SQL
if [ "$(psql -At -h "$HOST" -U postgres -d "$DB" -c "select count(*) from pg_namespace where nspname='campusasset'")" = "0" ]; then
  psql -v ON_ERROR_STOP=1 -h "$HOST" -U postgres -d "$DB" -f /migrations/202611250001_campusasset.sql
fi
psql -v ON_ERROR_STOP=1 -h "$HOST" -U postgres -d "$DB" -v app_password="${LOCAL_APP_PASSWORD}" <<'SQL'
select 'create role campusasset_app login inherit' where not exists (select 1 from pg_roles where rolname='campusasset_app') \gexec
grant campusasset_runtime to campusasset_app;
alter role campusasset_app password :'app_password';
SQL
if [ "$(psql -At -h "$HOST" -U postgres -d "$DB" -c "select count(*) from information_schema.columns where table_schema='campusasset' and table_name='inspections' and column_name='submission_id'")" = "0" ]; then
  psql -v ON_ERROR_STOP=1 -h "$HOST" -U postgres -d "$DB" -f /migrations/202611260001_audit_idempotency.sql
fi
if [ "$(psql -At -h "$HOST" -U postgres -d "$DB" -c "select count(*) from information_schema.tables where table_schema='campusasset' and table_name='inspection_plans'")" = "0" ]; then
  psql -v ON_ERROR_STOP=1 -h "$HOST" -U postgres -d "$DB" -f /migrations/202611270001_inspection_plans.sql
fi
if [ "$(psql -At -h "$HOST" -U postgres -d "$DB" -c "select count(*) from pg_constraint where conname='audit_events_action_check' and pg_get_constraintdef(oid) like '%account.password_reset%'")" = "0" ]; then
  psql -v ON_ERROR_STOP=1 -h "$HOST" -U postgres -d "$DB" -f /migrations/202611270002_account_audit.sql
fi
if [ "$(psql -At -h "$HOST" -U postgres -d "$DB" -c "select count(*) from information_schema.columns where table_schema='campusasset' and table_name='inspections' and column_name='deleted_at'")" = "0" ]; then
  psql -v ON_ERROR_STOP=1 -h "$HOST" -U postgres -d "$DB" -f /migrations/202611270003_journal_management.sql
fi
if [ "$(psql -At -h "$HOST" -U postgres -d "$DB" -c "select count(*) from information_schema.tables where table_schema='campusasset' and table_name='buildings'")" = "0" ]; then
  psql -v ON_ERROR_STOP=1 -h "$HOST" -U postgres -d "$DB" -f /migrations/202611280001_locations.sql
fi
if [ "$(psql -At -h "$HOST" -U postgres -d "$DB" -c "select count(*) from pg_constraint where conname='audit_events_action_check' and pg_get_constraintdef(oid) like '%account.delete%'")" = "0" ]; then
  psql -v ON_ERROR_STOP=1 -h "$HOST" -U postgres -d "$DB" -f /migrations/202611290001_account_delete_audit.sql
fi
