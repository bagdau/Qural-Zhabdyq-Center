begin;

-- Корпустар, қабаттар және кабинеттер: бөлек объектілер.
-- Жабдықтың computers.room / computers.building мәтін бағандары үйлесімділік үшін сақталады
-- және кабинет таңдалғанда серверде room_id бойынша толтырылады.

create table campusasset.buildings (
  id uuid primary key,
  name text not null check (char_length(name) between 1 and 80),
  address text not null default '' check (char_length(address) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index buildings_name_active_idx on campusasset.buildings (lower(name)) where deleted_at is null;

create table campusasset.floors (
  id uuid primary key,
  building_id uuid not null references campusasset.buildings(id),
  level smallint not null check (level between -5 and 100),
  title text not null default '' check (char_length(title) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, building_id)
);
create unique index floors_level_active_idx on campusasset.floors (building_id, level) where deleted_at is null;

create table campusasset.rooms (
  id uuid primary key,
  building_id uuid not null references campusasset.buildings(id),
  floor_id uuid,
  number text not null check (char_length(number) between 1 and 30),
  title text not null default '' check (char_length(title) <= 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (floor_id, building_id) references campusasset.floors(id, building_id)
);
create unique index rooms_number_active_idx on campusasset.rooms (building_id, lower(number)) where deleted_at is null;
create index rooms_floor_idx on campusasset.rooms (floor_id) where deleted_at is null;

alter table campusasset.computers add column room_id uuid references campusasset.rooms(id);
create index computers_room_idx on campusasset.computers (room_id) where deleted_at is null;

-- Бар жабдықтың мәтін бағандарынан корпустар мен кабинеттерді толтыру (қабат кейін көрсетіледі).
insert into campusasset.buildings (id, name)
select gen_random_uuid(), x.name
from (
  select distinct on (lower(name)) name
  from (select coalesce(nullif(btrim(building), ''), 'Корпус көрсетілмеген') as name from campusasset.computers where deleted_at is null) s
  order by lower(name), name
) x;

insert into campusasset.rooms (id, building_id, number)
select gen_random_uuid(), x.building_id, x.number
from (
  select distinct on (b.id, lower(btrim(c.room))) b.id as building_id, btrim(c.room) as number
  from campusasset.computers c
  join campusasset.buildings b on lower(b.name) = lower(coalesce(nullif(btrim(c.building), ''), 'Корпус көрсетілмеген')) and b.deleted_at is null
  where c.deleted_at is null and btrim(c.room) <> ''
  order by b.id, lower(btrim(c.room)), btrim(c.room)
) x;

update campusasset.computers c set room_id = r.id
from campusasset.rooms r
join campusasset.buildings b on b.id = r.building_id
where c.deleted_at is null and c.room_id is null
  and lower(btrim(c.room)) = lower(r.number)
  and lower(coalesce(nullif(btrim(c.building), ''), 'Корпус көрсетілмеген')) = lower(b.name);

revoke all on campusasset.buildings, campusasset.floors, campusasset.rooms from public, anon, authenticated, service_role;
grant select, insert, update on campusasset.buildings, campusasset.floors, campusasset.rooms to campusasset_runtime;
alter table campusasset.buildings enable row level security;
alter table campusasset.floors enable row level security;
alter table campusasset.rooms enable row level security;
create policy backend_buildings on campusasset.buildings to campusasset_runtime using (true) with check (true);
create policy backend_floors on campusasset.floors to campusasset_runtime using (true) with check (true);
create policy backend_rooms on campusasset.rooms to campusasset_runtime using (true) with check (true);

alter table campusasset.audit_events drop constraint if exists audit_events_action_check;
alter table campusasset.audit_events add constraint audit_events_action_check
  check (action in ('asset.create', 'asset.update', 'asset.delete', 'asset.export', 'account.export', 'account.create', 'account.invite', 'account.update', 'account.revoke', 'account.password_reset', 'check.update', 'check.delete', 'location.create', 'location.update', 'location.delete'));

commit;
