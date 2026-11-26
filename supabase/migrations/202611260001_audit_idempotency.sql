begin;

alter table campusasset.inspections add column submission_id uuid;
create unique index inspections_submission_id_idx on campusasset.inspections (submission_id) where submission_id is not null;

create table campusasset.audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  actor_email text not null,
  action text not null check (action in ('asset.create', 'asset.update', 'asset.delete', 'asset.export')),
  asset_id text,
  occurred_at timestamptz not null default now(),
  details jsonb not null default '{}'::jsonb
);
revoke all on campusasset.audit_events from public, anon, authenticated, service_role;
grant insert on campusasset.audit_events to campusasset_runtime;
grant usage on sequence campusasset.audit_events_id_seq to campusasset_runtime;
alter table campusasset.audit_events enable row level security;
create policy backend_audit_insert on campusasset.audit_events for insert to campusasset_runtime with check (true);

commit;
