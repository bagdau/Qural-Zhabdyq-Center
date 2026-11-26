begin;

create schema campusasset;
revoke all on schema campusasset from public, anon, authenticated, service_role;

create table campusasset.computers (
  id text primary key check (id ~ '^[A-Z0-9][A-Z0-9-]{2,39}$'),
  name text not null,
  room text not null,
  building text not null default '',
  inventory_no text not null default '',
  status text not null check (status in ('Жұмыс істейді', 'Жөндеу қажет', 'Қолданыста емес')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table campusasset.components (
  computer_id text not null references campusasset.computers(id) on delete cascade,
  kind text not null check (kind in ('system', 'monitor', 'keyboard', 'mouse')),
  model text not null,
  serial_number text not null,
  primary key (computer_id, kind)
);

create table campusasset.inspections (
  id text primary key,
  sequence_no bigint generated always as identity,
  computer_id text not null references campusasset.computers(id),
  inspector_id uuid,
  inspector text not null,
  result text not null check (result in ('Сәйкес', 'Ақау анықталды', 'Құрылғы жетіспейді')),
  note text not null default '',
  checked_at timestamptz not null default now()
);

create index inspections_history_idx on campusasset.inspections (computer_id, checked_at desc, sequence_no desc);

create role campusasset_runtime nologin;
grant usage on schema campusasset to campusasset_runtime;
grant select, insert, update on campusasset.computers to campusasset_runtime;
grant select, insert, update on campusasset.components to campusasset_runtime;
grant select, insert on campusasset.inspections to campusasset_runtime;
grant usage on sequence campusasset.inspections_sequence_no_seq to campusasset_runtime;
revoke all on all tables in schema campusasset from public, anon, authenticated, service_role;

alter table campusasset.computers enable row level security;
alter table campusasset.components enable row level security;
alter table campusasset.inspections enable row level security;
create policy backend_computers on campusasset.computers to campusasset_runtime using (true) with check (true);
create policy backend_components on campusasset.components to campusasset_runtime using (true) with check (true);
create policy backend_inspections on campusasset.inspections to campusasset_runtime using (true) with check (true);

commit;
