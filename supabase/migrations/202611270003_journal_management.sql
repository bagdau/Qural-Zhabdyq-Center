begin;

alter table campusasset.inspections add column deleted_at timestamptz;
alter table campusasset.inspections add column updated_at timestamptz not null default now();
grant update on campusasset.inspections to campusasset_runtime;
create index inspections_active_history_idx on campusasset.inspections (computer_id, checked_at desc, sequence_no desc) where deleted_at is null;

alter table campusasset.audit_events drop constraint if exists audit_events_action_check;
alter table campusasset.audit_events add constraint audit_events_action_check
  check (action in ('asset.create', 'asset.update', 'asset.delete', 'asset.export', 'account.export', 'account.create', 'account.invite', 'account.update', 'account.revoke', 'account.password_reset', 'check.update', 'check.delete'));

commit;
