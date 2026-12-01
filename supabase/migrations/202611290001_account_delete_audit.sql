begin;

alter table campusasset.audit_events drop constraint if exists audit_events_action_check;
alter table campusasset.audit_events add constraint audit_events_action_check
  check (action in ('asset.create', 'asset.update', 'asset.delete', 'asset.export', 'account.export', 'account.create', 'account.invite', 'account.update', 'account.revoke', 'account.password_reset', 'account.delete', 'check.update', 'check.delete', 'location.create', 'location.update', 'location.delete'));

commit;
