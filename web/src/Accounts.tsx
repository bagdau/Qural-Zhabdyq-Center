import { useEffect, useState, type FormEvent } from 'react';
import { api } from './api';
import { useI18n } from './i18n';
import './accounts.css';

type AccountRole = 'admin' | 'employee' | 'specialist';
type Account = { id: string; email: string; name: string; role: AccountRole | null; createdAt: string; lastSignInAt: string | null };
const roles: AccountRole[] = ['specialist', 'employee', 'admin'];

export function Accounts({ currentUserId }: { currentUserId: string }) {
  const { t, date } = useI18n();
  const [users, setUsers] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Account | null>(null);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<AccountRole | null>('specialist');
  const [password, setPassword] = useState('');
  const refresh = async () => { const data = await api<{ users: Account[] }>('admin/users'); setUsers(data.users); };
  useEffect(() => { let live = true; api<{ users: Account[] }>('admin/users').then(data => { if (live) setUsers(data.users); }).catch(cause => { if (live) setError((cause as Error).message); }).finally(() => { if (live) setLoading(false); }); return () => { live = false; }; }, []);
  const showNew = () => { setEditing(null); setEmail(''); setName(''); setRole('specialist'); setPassword(''); setError(''); setNotice(''); setOpen(true); };
  const showEdit = (user: Account) => { setEditing(user); setEmail(user.email); setName(user.name); setRole(user.role); setPassword(''); setError(''); setNotice(''); setOpen(true); };
  const close = () => { if (busy) return; setPassword(''); setOpen(false); };
  useEffect(() => { if (!open) return; const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) close(); }; document.addEventListener('keydown', onKey); return () => document.removeEventListener('keydown', onKey); }, [open, busy]);
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (busy) return;
    if (editing?.id === currentUserId && role !== 'admin') { setError('accounts.selfRole'); setPassword(''); return; }
    if (editing && editing.role !== null && role === null && !confirm(t('accounts.confirmRevoke', { name: editing.name }))) { setPassword(''); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const body = editing ? { email: email.trim(), name: name.trim(), role, ...(password ? { password } : {}) } : { email: email.trim(), name: name.trim(), role, password };
      await api(editing ? `admin/users/${encodeURIComponent(editing.id)}` : 'admin/users', { method: editing ? 'PATCH' : 'POST', body: JSON.stringify(body) });
      await refresh(); setOpen(false); setNotice(editing ? 'accounts.updated' : 'accounts.created');
    } catch (cause) { setError((cause as Error).message); }
    finally { setPassword(''); setBusy(false); }
  };
  const remove = async (user: Account) => {
    if (busy || user.id === currentUserId) return;
    if (!confirm(t('accounts.confirmDelete', { name: user.name || user.email, email: user.email }))) return;
    setBusy(true); setError(''); setNotice('');
    try { await api(`admin/users/${encodeURIComponent(user.id)}`, { method: 'DELETE' }); await refresh(); setNotice('accounts.deleted'); }
    catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  };
  const downloadBackup = async () => {
    setError('');
    try {
      const response = await fetch('/api/admin/users/backup', { credentials:'same-origin', cache:'no-store' });
      if (!response.ok) throw new Error('accounts.backupFailed');
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url; link.download = `qural-zhabdyq-accounts-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) { setError((cause as Error).message); }
  };
  const active = users.filter(user => user.role !== null).length;
  return <section className="page accounts-page"><div className="heading accounts-heading"><div><span className="eyebrow">{t('accounts.eyebrow')}</span><h1>{t('accounts.title')}</h1><p className="muted">{t('accounts.lead')}</p></div><div className="accounts-heading-actions"><button className="secondary" type="button" onClick={() => void downloadBackup()}>{t('accounts.backup')}</button><button className="primary" type="button" onClick={showNew}>{t('accounts.add')}</button></div></div>
    <div className="accounts-summary"><div><span>{t('accounts.total')}</span><strong>{users.length}</strong></div><div><span>{t('accounts.active')}</span><strong>{active}</strong></div><div><span>{t('accounts.revoked')}</span><strong>{users.length - active}</strong></div></div>
    {notice && <p className="message" role="status">{t(notice)}</p>}{error && !open && <p className="error" role="alert">{t(error)}</p>}
    <div className="accounts-list">{users.map(user => <article className="panel account-card" key={user.id}><div className="account-avatar" aria-hidden="true">{(user.name || user.email).slice(0, 1).toUpperCase()}</div><div className="account-main"><strong>{user.name || user.email}</strong><span>{user.email}</span><small>{t('accounts.lastSignIn')}: {user.lastSignInAt ? date(user.lastSignInAt) : t('accounts.never')}</small></div><span className={`account-role${user.role ? '' : ' revoked'}`}>{user.role ? t(`accounts.role.${user.role}`) : t('accounts.revoked')}</span><span className="account-actions"><button className="secondary" type="button" onClick={() => showEdit(user)}>{t('accounts.edit')}</button>{user.id !== currentUserId && <button className="danger-soft" type="button" onClick={() => void remove(user)} disabled={busy} aria-label={`${t('accounts.delete')}: ${user.name || user.email}`}>{t('accounts.delete')}</button>}</span></article>)}</div>
    {!loading && !users.length && <div className="empty panel"><p>{t('accounts.empty')}</p></div>}{loading && <p className="muted" role="status">{t('loading')}</p>}
    {open && <div className="modal-backdrop account-modal-backdrop"><section className="modal account-modal" role="dialog" aria-modal="true" aria-labelledby="accounts-form-title"><div className="account-modal-head"><h2 id="accounts-form-title">{t(editing ? 'accounts.editTitle' : 'accounts.newTitle')}</h2><button className="ghost icon" type="button" onClick={close} aria-label={t('close')}>×</button></div><form onSubmit={save}><label>{t('accounts.name')}<input type="text" value={name} onChange={event => setName(event.target.value)} maxLength={100} autoComplete="name" required disabled={busy} autoFocus/></label><label>{t('accounts.email')}<input type="email" value={email} onChange={event => setEmail(event.target.value)} maxLength={254} autoComplete="email" required disabled={busy}/></label><label>{t('accounts.role')}<select value={role || ''} onChange={event => setRole(event.target.value ? event.target.value as AccountRole : null)} disabled={busy || editing?.id === currentUserId} required={!editing}>{roles.map(item => <option value={item} key={item}>{t(`accounts.role.${item}`)}</option>)}{editing && <option value="">{t('accounts.revokeRole')}</option>}</select></label><label>{editing ? t('accounts.newPassword') : t('accounts.tempPassword')}<input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="new-password" required={!editing} disabled={busy}/></label><p className="muted account-password-hint">{t(editing ? 'accounts.passwordOptional' : 'accounts.passwordHint')}</p>{error && <p className="error" role="alert">{t(error)}</p>}<div className="account-modal-actions"><button type="button" className="secondary" onClick={close} disabled={busy}>{t('accounts.cancel')}</button><button type="submit" className="primary" disabled={busy}>{busy ? t('accounts.saving') : t('save')}</button></div></form></section></div>}
  </section>;
}
