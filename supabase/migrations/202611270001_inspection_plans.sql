begin;

create table campusasset.inspection_plans (
  id uuid primary key,
  computer_id text not null references campusasset.computers(id),
  title text not null check (char_length(title) between 3 and 120),
  due_date date not null,
  status text not null default 'planned' check (status in ('planned', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  inspection_id text unique references campusasset.inspections(id),
  constraint inspection_plan_completion check (
    (status = 'completed' and completed_at is not null and inspection_id is not null)
    or (status <> 'completed' and completed_at is null and inspection_id is null)
  )
);

create index inspection_plans_open_idx on campusasset.inspection_plans (computer_id, due_date, created_at) where status = 'planned';
create index inspection_plans_calendar_idx on campusasset.inspection_plans (due_date, id) where status <> 'cancelled';

revoke all on campusasset.inspection_plans from public, anon, authenticated, service_role;
grant select, insert, update on campusasset.inspection_plans to campusasset_runtime;
alter table campusasset.inspection_plans enable row level security;
create policy backend_inspection_plans on campusasset.inspection_plans to campusasset_runtime using (true) with check (true);

commit;
