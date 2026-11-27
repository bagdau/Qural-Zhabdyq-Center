import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { api, type Asset, type Check } from './api';
import { useI18n } from './i18n';
import './planning.css';

export type Plan = {
  id: string;
  assetId: string;
  title: string;
  dueDate: string;
  status: 'planned' | 'completed';
  createdAt: string;
  completedAt: string | null;
  checkId: string | null;
};
type CalendarItem = { kind: 'plan'; plan: Plan } | { kind: 'check'; check: Check };

const localIso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const parseDay = (iso: string) => {
  const [year, month, day] = iso.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
};
const dayNumber = (date: Date) => Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
const daysBetween = (a: Date, b: Date) => dayNumber(b) - dayNumber(a);
const getLane = (plan: Plan, today: string) => plan.status === 'completed' ? 'completed' : plan.dueDate.slice(0, 10) < today ? 'overdue' : 'upcoming';
const calendarDay = (plan: Plan) => {
  if (plan.status === 'completed' && plan.completedAt) {
    const completed = new Date(plan.completedAt);
    if (!Number.isNaN(completed.valueOf())) return localIso(completed);
  }
  return plan.dueDate.slice(0, 10);
};
const localDateTime = (iso: string) => {
  const value = new Date(iso);
  return `${localIso(value)}T${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
};
const results = ['Сәйкес', 'Ақау анықталды', 'Құрылғы жетіспейді'];

export function Planning({ admin, assets, onOpenPassport }: { admin: boolean; assets: Asset[]; onOpenPassport: (id: string) => void }) {
  const { t, locale, date } = useI18n();
  const today = localIso(new Date());
  const [plans, setPlans] = useState<Plan[]>([]);
  const [checks, setChecks] = useState<Check[]>([]);
  const [month, setMonth] = useState(() => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), 1); });
  const [selectedDay, setSelectedDay] = useState(today);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Plan | null>(null);
  const [assetId, setAssetId] = useState('');
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(today);
  const [editingCheck, setEditingCheck] = useState<Check | null>(null);
  const [checkResult, setCheckResult] = useState(results[0]);
  const [checkNote, setCheckNote] = useState('');
  const [checkedAt, setCheckedAt] = useState('');
  const [checkLoading, setCheckLoading] = useState(false);
  const requestId = useRef(0);
  const mounted = useRef(false);
  const assetNames = useMemo(() => new Map(assets.map(asset => [asset.id, asset.name])), [assets]);
  const refresh = useCallback(async () => {
    const current = ++requestId.current;
    try {
      const [planData, checkData] = await Promise.all([api<{ plans: Plan[] }>('plans'), api<{ checks: Check[] }>('checks')]);
      if (mounted.current && current === requestId.current) { setPlans(planData.plans); setChecks(checkData.checks); setError(''); }
    } catch (cause) {
      if (mounted.current && current === requestId.current) setError((cause as Error).message);
      throw cause;
    } finally {
      if (mounted.current && current === requestId.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    void refresh().catch(() => {});
    const onFocus = () => { void refresh().catch(() => {}); };
    const onVisibility = () => { if (document.visibilityState === 'visible') onFocus(); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => { mounted.current = false; requestId.current++; window.removeEventListener('focus', onFocus); document.removeEventListener('visibilitychange', onVisibility); };
  }, [refresh]);

  const lanes = useMemo(() => {
    const result: Record<'upcoming' | 'overdue' | 'completed', Plan[]> = { upcoming: [], overdue: [], completed: [] };
    for (const plan of plans) result[getLane(plan, today)].push(plan);
    result.upcoming.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    result.overdue.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    result.completed.sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''));
    return result;
  }, [plans, today]);
  const byDay = useMemo(() => {
    const map = new Map<string, CalendarItem[]>();
    const linked = new Set(plans.filter(plan => plan.status === 'completed' && plan.checkId).map(plan => plan.checkId));
    for (const check of checks) {
      if (linked.has(check.id)) continue;
      const checked = new Date(check.checkedAt);
      if (Number.isNaN(checked.valueOf())) continue;
      const key = localIso(checked);
      map.set(key, [...(map.get(key) || []), { kind: 'check', check }]);
    }
    for (const plan of plans) { const key = calendarDay(plan); map.set(key, [...(map.get(key) || []), { kind: 'plan', plan }]); }
    return map;
  }, [plans, checks]);
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const cellCount = Math.ceil((offset + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) / 7) * 7;
  const cells = Array.from({ length: cellCount }, (_, index) => new Date(month.getFullYear(), month.getMonth(), index - offset + 1));
  const weekdays = Array.from({ length: 7 }, (_, index) => new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(2024, 0, index + 1)));
  const dayPlans = byDay.get(selectedDay) || [];
  const monthName = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(month);
  const dayLabel = (iso: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(parseDay(iso));
  const openNew = () => { setEditing(null); setAssetId(assets[0]?.id || ''); setTitle(''); setDueDate(selectedDay); setError(''); setFormOpen(true); };
  const openEdit = (plan: Plan) => { setEditing(plan); setAssetId(plan.assetId); setTitle(plan.title); setDueDate(plan.dueDate.slice(0, 10)); setError(''); setFormOpen(true); };
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (busy) return;
    const submittedDate = String(new FormData(event.currentTarget).get('dueDate') || dueDate);
    setBusy(true); setError('');
    try {
      if (editing) await api(`plans/${encodeURIComponent(editing.id)}`, { method: 'PATCH', body: JSON.stringify({ title: title.trim(), dueDate: submittedDate }) });
      else await api('plans', { method: 'POST', body: JSON.stringify({ assetId, title: title.trim(), dueDate: submittedDate }) });
      await refresh(); setFormOpen(false);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  };
  const cancel = async (plan: Plan) => {
    if (!confirm(t('plan.confirmCancel', { title: plan.title }))) return;
    setBusy(true); setError('');
    try { await api(`plans/${encodeURIComponent(plan.id)}`, { method: 'DELETE' }); await refresh(); setFormOpen(false); }
    catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  };
  const openCheck = async (checkId: string) => {
    if (!admin || !checkId || checkLoading || busy) return;
    setCheckLoading(true); setError('');
    try {
      const data = await api<{ checks: Check[] }>('checks');
      const check = data.checks.find(item => item.id === checkId);
      if (!check) { await refresh(); return; }
      setEditingCheck(check);
      setCheckResult(check.result);
      setCheckNote(check.note || '');
      setCheckedAt(localDateTime(check.checkedAt));
    } catch (cause) { setError((cause as Error).message); }
    finally { setCheckLoading(false); }
  };
  const saveCheck = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!admin || !editingCheck || busy) return;
    const submitted = new Date(checkedAt);
    if (Number.isNaN(submitted.valueOf())) return;
    setBusy(true); setError('');
    try {
      await api(`checks/${encodeURIComponent(editingCheck.id)}`, { method: 'PATCH', body: JSON.stringify({ result: checkResult, note: checkNote, checkedAt: submitted.toISOString() }) });
      window.dispatchEvent(new Event('campusasset:data-changed'));
      await refresh();
      setSelectedDay(localIso(submitted));
      setMonth(new Date(submitted.getFullYear(), submitted.getMonth(), 1));
      setEditingCheck(null);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  };
  const deleteCheck = async () => {
    if (!admin || !editingCheck || busy || !confirm(t('journal.confirmDelete', { id: editingCheck.id }))) return;
    const affectedPlan = plans.find(item => item.checkId === editingCheck.id);
    setBusy(true); setError('');
    try {
      await api(`checks/${encodeURIComponent(editingCheck.id)}`, { method: 'DELETE' });
      window.dispatchEvent(new Event('campusasset:data-changed'));
      await refresh();
      if (affectedPlan) { setSelectedDay(affectedPlan.dueDate.slice(0, 10)); setMonth(new Date(parseDay(affectedPlan.dueDate).getFullYear(), parseDay(affectedPlan.dueDate).getMonth(), 1)); }
      setEditingCheck(null);
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  };
  useEffect(() => {
    if (!formOpen && !editingCheck) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) { setFormOpen(false); setEditingCheck(null); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [formOpen, editingCheck, busy]);

  const sla = (plan: Plan) => {
    const created = parseDay(plan.createdAt);
    const due = parseDay(plan.dueDate);
    const total = Math.max(1, daysBetween(created, due));
    const elapsed = Math.max(0, daysBetween(created, new Date()));
    return Math.max(0, Math.min(100, Math.round(elapsed / total * 100)));
  };
  const slaLabel = (plan: Plan) => {
    if (plan.status === 'completed') return t('plan.doneOn', { date: plan.completedAt ? date(plan.completedAt) : dayLabel(plan.dueDate) });
    const left = daysBetween(new Date(), parseDay(plan.dueDate));
    return left < 0 ? t('plan.lateDays', { n: -left }) : left === 0 ? t('plan.dueToday') : t('plan.leftDays', { n: left });
  };
  const taskCard = (plan: Plan) => {
    const lane = getLane(plan, today);
    return <article className={`plan-task plan-${lane}`} key={plan.id}>
      <div className="plan-task-top"><span className="plan-task-date">{dayLabel(plan.dueDate)}</span><span className="plan-task-code">{plan.assetId}</span></div>
      <h4>{plan.title}</h4><p>{assetNames.get(plan.assetId) || plan.assetId}</p>
      <div className="plan-sla"><div className="plan-sla-head"><span>{t('plan.sla')}</span><strong>{slaLabel(plan)}</strong></div><div className="plan-sla-track" role="meter" aria-label={`${t('plan.sla')}: ${slaLabel(plan)}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={plan.status === 'completed' ? 100 : sla(plan)}><i style={{ width: `${plan.status === 'completed' ? 100 : sla(plan)}%` }} /></div></div>
      <div className="plan-task-actions"><button type="button" className="ghost" onClick={() => onOpenPassport(plan.assetId)}>{t('plan.passport')}</button>{admin && plan.status === 'planned' && <button type="button" className="ghost" onClick={() => openEdit(plan)}>{t('plan.edit')}</button>}{admin && plan.status === 'completed' && plan.checkId && <button type="button" className="ghost" disabled={checkLoading || busy} onClick={() => void openCheck(plan.checkId || '')}>{t('journal.edit')}</button>}</div>
    </article>;
  };

  return <section className="page planning-page"><div className="heading plan-heading"><div><span className="eyebrow">{t('plan.eyebrow')}</span><h1>{t('plan.title')}</h1><p className="muted">{t('plan.lead')}</p></div>{admin && <button className="primary" type="button" onClick={openNew} disabled={!assets.length}>{t('plan.add')}</button>}</div>
    {error && !formOpen && !editingCheck && <p className="error" role="alert">{t(error)}</p>}
    <div className="plan-summary" aria-label={t('plan.summary')}><div><span>{t('plan.upcoming')}</span><strong>{lanes.upcoming.length}</strong></div><div><span>{t('plan.overdue')}</span><strong>{lanes.overdue.length}</strong></div><div><span>{t('plan.completed')}</span><strong>{lanes.completed.length}</strong></div></div>
    <div className="plan-layout"><section className="panel plan-calendar" aria-label={t('plan.calendar')}><div className="plan-cal-head"><div><h2>{t('plan.calendar')}</h2><p className="muted">{t('plan.calendarHint')}</p></div><div className="plan-month-nav"><button type="button" className="ghost icon" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label={t('plan.prevMonth')}>‹</button><strong aria-live="polite">{monthName}</strong><button type="button" className="ghost icon" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label={t('plan.nextMonth')}>›</button><button type="button" className="secondary" onClick={() => { setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1)); setSelectedDay(today); }}>{t('plan.today')}</button></div></div>
      <div className="plan-weekdays" aria-hidden="true">{weekdays.map((day, index) => <span key={index}>{day}</span>)}</div><div className="plan-month-grid">{cells.map(cell => { const key = localIso(cell); const items = byDay.get(key) || []; return <button type="button" key={key} className={`plan-day${cell.getMonth() === month.getMonth() ? '' : ' outside'}${key === today ? ' today' : ''}${key === selectedDay ? ' selected' : ''}`} aria-pressed={key === selectedDay} aria-label={`${dayLabel(key)}, ${t('plan.eventCount', { n: items.length })}`} onClick={() => setSelectedDay(key)}><span className="plan-day-number">{cell.getDate()}</span><span className="plan-day-events">{items.slice(0, 2).map(item => item.kind === 'check' ? <span key={`check-${item.check.id}`} className="plan-event plan-check-event" title={`${t('plan.checkedEvent')} · ${item.check.assetId}`}>{t('plan.checkedEvent')} · {item.check.assetId}</span> : <span key={`plan-${item.plan.id}`} className={`plan-event plan-${getLane(item.plan, today)}`} title={item.plan.title}>{item.plan.status === 'completed' ? `${t('plan.checkedEvent')} · ${item.plan.assetId}` : item.plan.title}</span>)}{items.length > 2 && <span className="plan-more">+{items.length - 2}</span>}</span></button>; })}</div>
      <div className="plan-selected"><h3>{dayLabel(selectedDay)}</h3>{dayPlans.length ? <ul>{dayPlans.map(item => item.kind === 'check' ? <li key={`check-${item.check.id}`}><span className="plan-dot plan-check-dot"/><button type="button" onClick={() => onOpenPassport(item.check.assetId)}>{t('plan.checkedEvent')} · {item.check.assetId} · {t(`v.${item.check.result}`)}</button>{admin && <button type="button" className="plan-check-edit" disabled={checkLoading || busy} onClick={() => void openCheck(item.check.id)}>{t('journal.edit')}</button>}</li> : <li key={`plan-${item.plan.id}`}><span className={`plan-dot plan-${getLane(item.plan, today)}`}/><button type="button" onClick={() => onOpenPassport(item.plan.assetId)}>{item.plan.status === 'completed' ? `${t('plan.checkedEvent')} · ` : ''}{item.plan.title} · {item.plan.assetId}</button>{admin && item.plan.status === 'completed' && item.plan.checkId && <button type="button" className="plan-check-edit" disabled={checkLoading || busy} onClick={() => void openCheck(item.plan.checkId || '')}>{t('journal.edit')}</button>}</li>)}</ul> : <p className="muted">{t('plan.emptyDay')}</p>}</div></section>
      <aside className="panel plan-side"><h2>{t('plan.nearest')}</h2>{[...lanes.overdue, ...lanes.upcoming].slice(0, 4).length ? [...lanes.overdue, ...lanes.upcoming].slice(0, 4).map(taskCard) : <p className="muted">{t('plan.noOpen')}</p>}</aside></div>
    <section className="plan-board" aria-label={t('plan.board')}><div className="plan-board-head"><div><h2>{t('plan.board')}</h2><p className="muted">{t('plan.boardHint')}</p></div></div><div className="plan-lanes">{(['upcoming', 'overdue', 'completed'] as const).map(lane => <section className={`plan-lane plan-lane-${lane}`} key={lane} aria-label={t(`plan.${lane}`)}><header><span>{t(`plan.${lane}`)}</span><b>{lanes[lane].length}</b></header><div className="plan-lane-body">{lanes[lane].length ? lanes[lane].map(taskCard) : <p className="muted">{t('plan.emptyLane')}</p>}</div></section>)}</div></section>
    {loading && <p className="muted" role="status">{t('loading')}</p>}
    {formOpen && <div className="modal-backdrop plan-modal-backdrop"><section className="modal plan-modal" role="dialog" aria-modal="true" aria-labelledby="plan-form-heading"><div className="plan-form-head"><h2 id="plan-form-heading">{editing ? t('plan.editTitle') : t('plan.newTitle')}</h2><button className="ghost icon" type="button" aria-label={t('close')} onClick={() => setFormOpen(false)}>×</button></div><form onSubmit={save}><label>{t('plan.asset')}<select value={assetId} onChange={event => setAssetId(event.target.value)} disabled={!!editing || busy} required>{assets.map(asset => <option value={asset.id} key={asset.id}>{asset.id} · {asset.name}</option>)}</select></label><label>{t('plan.taskTitle')}<input value={title} onChange={event => setTitle(event.target.value)} maxLength={120} required autoFocus disabled={busy}/></label><label>{t('plan.dueDate')}<input type="date" name="dueDate" value={dueDate} onChange={event => setDueDate(event.target.value)} required disabled={busy}/></label>{error && <p className="error" role="alert">{t(error)}</p>}<div className="plan-form-actions">{editing && <button className="danger" type="button" disabled={busy} onClick={() => void cancel(editing)}>{t('plan.cancelTask')}</button>}<button className="secondary" type="button" disabled={busy} onClick={() => setFormOpen(false)}>{t('plan.closeForm')}</button><button className="primary" type="submit" disabled={busy}>{busy ? t('plan.saving') : t('save')}</button></div></form></section></div>}
    {admin && editingCheck && <div className="modal-backdrop plan-modal-backdrop"><section className="modal plan-modal" role="dialog" aria-modal="true" aria-labelledby="plan-check-heading"><div className="plan-form-head"><h2 id="plan-check-heading">{t('journal.editTitle')}</h2><button className="ghost icon" type="button" aria-label={t('close')} disabled={busy} onClick={() => setEditingCheck(null)}>×</button></div><form onSubmit={event => void saveCheck(event)}><p className="muted">{editingCheck.assetId} · {assetNames.get(editingCheck.assetId) || editingCheck.assetId}</p><label>{t('check.result')}<select value={checkResult} onChange={event => setCheckResult(event.target.value)} disabled={busy} required autoFocus>{!results.includes(checkResult) && <option value={checkResult}>{checkResult}</option>}{results.map(result => <option key={result} value={result}>{t(`v.${result}`)}</option>)}</select></label><label>{t('journal.checkedAt')}<input type="datetime-local" value={checkedAt} onChange={event => setCheckedAt(event.target.value)} required disabled={busy}/></label><label>{t('journal.note')}<textarea value={checkNote} onChange={event => setCheckNote(event.target.value)} maxLength={500} disabled={busy}/></label>{error && <p className="error" role="alert">{t(error)}</p>}<div className="plan-form-actions"><button className="danger" type="button" disabled={busy} onClick={() => void deleteCheck()}>{t('journal.delete')}</button><button className="secondary" type="button" disabled={busy} onClick={() => setEditingCheck(null)}>{t('journal.cancel')}</button><button className="primary" type="submit" disabled={busy}>{busy ? t('journal.saving') : t('journal.save')}</button></div></form></section></div>}
  </section>;
}
