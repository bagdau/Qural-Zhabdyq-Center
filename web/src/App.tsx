import { useEffect, useMemo, useRef, useState } from 'react';
import { api, downloadExcel, type Asset, type Check, type User, type Locations } from './api';
import { Scanner } from './Scanner';
import { AssetEditor } from './AssetEditor';
import { LocationsPage } from './Locations';
import { Planning, type Plan } from './Planning';
import { Accounts } from './Accounts';
import { Workspace } from './Workspace';
import { Login } from './Login';
import { langs, useI18n, type Lang } from './i18n';
import { DatePicker, Presence, Select, toIso } from './ui';
import { ThemeToggle, reducedMotion } from './theme';
import { PrintSheet, type PrintTarget } from './PrintSheet';
import './journal-admin.css';
import { flushSync } from 'react-dom';

type View = 'workspace' | 'assets' | 'scanner' | 'journal' | 'planning' | 'passport' | 'admin' | 'accounts' | 'locations';
const results = ['Сәйкес','Ақау анықталды','Құрылғы жетіспейді'];
const statuses = ['Жұмыс істейді','Жөндеу қажет','Қолданыста емес'];
const guideSeenKey = 'qz-guide-seen';
type JournalDraft = { assetId: string; result: string; note: string; checkedAt: string };
function localDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
const initialView = (): { view: View; id: string } => {
  const match = /^\/computer\/([A-Za-z0-9-]{3,40})\/?$/.exec(location.pathname);
  if (match) return { view:'passport', id:match[1].toUpperCase() };
  const tab = new URLSearchParams(location.search).get('tab');
  return { view: tab === 'workspace' || tab === 'scanner' || tab === 'journal' || tab === 'planning' || tab === 'admin' || tab === 'accounts' || tab === 'locations' ? tab : 'assets', id:'' };
};

const iconPaths: Record<string,string> = {
  archive:'M3 5h18v4H3z|M5 9v10h14V9|M10 13h4', scan:'M8 3H5a2 2 0 0 0-2 2v3|M16 3h3a2 2 0 0 1 2 2v3|M3 16v3a2 2 0 0 0 2 2h3|M21 16v3a2 2 0 0 1-2 2h-3|M3 12h18',
  journal:'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z|M9 8h6|M9 12h6|M9 16h4', calendar:'M4 5h16v16H4z|M4 10h16|M8 3v4|M16 3v4|M8 14h2|M14 14h2|M8 18h2', shield:'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z|M9 12l2 2 4-4',
  plus:'M12 5v14|M5 12h14', download:'M12 3v12|M8 11l4 4 4-4|M4 20h16', search:'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z|M16 16l4 4',
  filter:'M4 7h10|M18 7h2|M4 17h2|M10 17h10|M14 5v4|M6 15v4', chevron:'M9 6l6 6-6 6', back:'M20 12H5|M11 6l-6 6 6 6', close:'M6 6l12 12|M18 6L6 18',
  edit:'M14 5l5 5|M4 20l5-1L21 7l-4-4L5 15z', monitor:'M3 5h18v12H3z|M12 17v4|M8 21h8', keyboard:'M2 6h20v12H2z|M6 10h1|M10 10h1|M14 10h1|M18 10h1|M7 14h10',
  mouse:'M6 9a6 6 0 0 1 12 0v6a6 6 0 0 1-12 0z|M12 6v4', cpu:'M7 7h10v10H7z|M9 3v4|M15 3v4|M9 17v4|M15 17v4|M3 9h4|M3 15h4|M17 9h4|M17 15h4',
  check:'M5 12l4 4 10-10', warning:'M12 4l9 16H3z|M12 10v4|M12 17h.01', logout:'M9 4H5v16h4|M16 8l4 4-4 4|M20 12H9', user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M4 21a8 8 0 0 1 16 0',
  building:'M4 21V4h11v17|M15 9h5v12|M2 21h20|M8 8h3|M8 12h3|M8 16h3', clock:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z|M12 7v5l3 2', wrench:'M14 6a4 4 0 0 0 5 5l-9 9a2 2 0 0 1-3-3l9-9z', ban:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z|M6 6l12 12',
  help:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z|M9.5 9.2a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8|M12 17h.01', print:'M6 9V3h12v6|M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2|M6 14h12v7H6z|M18 12h.01'
};
function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{iconPaths[name].split('|').map(d => <path key={d} d={d}/>)}</svg>;
}
const statusTone = (value: string) => value === 'Жұмыс істейді' || value === 'Сәйкес' ? 'ok' : value === 'Жөндеу қажет' || value === 'Ақау анықталды' ? 'warn' : value === 'Қолданыста емес' || value === 'Құрылғы жетіспейді' ? 'bad' : 'off';
function Chip({ value }: { value: string }) { const i18n = useI18n(); return <span className={`chip ${statusTone(value)}`}>{i18n.value(value)}</span>; }
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
function Counter({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  const prev = useRef(0);
  useEffect(() => {
    if (reducedMotion()) { setShown(value); prev.current = value; return; }
    const from = prev.current, start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / 700);
      setShown(Math.round(from + (value - from) * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(tick); else prev.current = value;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{shown}</>;
}
function Kpi({ label, value, hint, tone, icon, percent }: { label: string; value: number; hint: string; tone: string; icon: string; percent?: number }) {
  return <article className={`kpi ${tone}`}><div className="kpi-top"><span>{label}</span><span className="kpi-icon"><Icon name={icon} size={18}/></span></div><strong><Counter value={value}/><small>{hint}</small></strong>{percent !== undefined && <div className="bar"><i style={{width:`${percent}%`}}/></div>}</article>;
}
function LangSwitch() {
  const { lang, setLang, t } = useI18n();
  return <Select className="lang-select" label={t('language')} value={lang} options={langs.map(item => ({ value: item.code, label: item.name }))} onChange={next => setLang(next as Lang)}/>;
}
function Guide({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const [step, setStep] = useState(0);
  const steps = [['search','s1'],['scan','s2'],['archive','s3'],['check','s4'],['journal','s5']];
  const [icon, key] = steps[step];
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}><section className="modal sheet guide" role="dialog" aria-modal="true" aria-label={t('guide.title')}>
    <div className="drawer-handle"><span/></div>
    <div className="heading sheet-head"><h2><Icon name="help" size={22}/>{t('guide.title')}</h2><button className="ghost icon" onClick={onClose} aria-label={t('close')}><Icon name="close"/></button></div>
    <p className="eyebrow-label guide-step">{t('guide.step', { n: step + 1, m: steps.length })}</p>
    <div className="guide-body"><span className="guide-icon"><Icon name={icon} size={36}/></span><h3>{t(`guide.${key}.t`)}</h3><p>{t(`guide.${key}.d`)}</p></div>
    <div className="dots" aria-hidden="true">{steps.map((_, index) => <i key={index} className={index === step ? 'on' : ''}/>)}</div>
    <div className="actions two"><button className="secondary" onClick={() => setStep(step - 1)} disabled={step === 0}>{t('guide.prev')}</button>{step < steps.length - 1 ? <button className="primary" onClick={() => setStep(step + 1)}>{t('guide.next')}</button> : <button className="primary" onClick={onClose}>{t('guide.done')}</button>}</div>
  </section></div>;
}

export function App() {
  const { t, value, date, lang } = useI18n();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [route, setRoute] = useState(initialView);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [checks, setChecks] = useState<Check[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [passport, setPassport] = useState<{asset:Asset;checks:Check[]} | null>(null);
  const [origins, setOrigins] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [room, setRoom] = useState('');
  const [status, setStatus] = useState('');
  const [drawer, setDrawer] = useState(false);
  const [guide, setGuide] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [guideSeen, setGuideSeen] = useState(() => localStorage.getItem(guideSeenKey) === '1');
  const opener = useRef<HTMLButtonElement>(null);
  const drawerStart = useRef<number | null>(null);
  const listScroll = useRef(0);
  const [result, setResult] = useState(results[0]);
  const [note, setNote] = useState('');
  const [confirmCheck, setConfirmCheck] = useState(false);
  const [checkError, setCheckError] = useState('');
  const [sending, setSending] = useState(false);
  const submission = useRef(crypto.randomUUID());
  const [editing, setEditing] = useState<Asset | 'new' | null>(null);
  const [assetDraft, setAssetDraft] = useState<Record<string,string>>({});
  const [locations, setLocations] = useState<Locations>({ buildings: [], floors: [], rooms: [] });
  const [assetError, setAssetError] = useState('');
  const [assetSaving, setAssetSaving] = useState(false);
  const [printTarget, setPrintTarget] = useState<PrintTarget | null>(null);
  const [printQrSrc, setPrintQrSrc] = useState('');
  const printQrUrl = useRef('');
  const [journalEditing, setJournalEditing] = useState<Check | 'new' | null>(null);
  const [journalDraft, setJournalDraft] = useState<JournalDraft>({assetId:'',result:results[0],note:'',checkedAt:''});
  const [journalBusy, setJournalBusy] = useState(false);
  const [journalError, setJournalError] = useState('');
  const journalSubmission = useRef(crypto.randomUUID());
  const journalOpener = useRef<HTMLButtonElement | null>(null);

  const resetPrivate = () => { setUser(null); setAssets([]); setChecks([]); setPlans([]); setLocations({ buildings: [], floors: [], rooms: [] }); setPassport(null); setOrigins([]); setConfirmCheck(false); setJournalEditing(null); setGuide(false); };
  const closeGuide = () => { setGuide(false); setGuideSeen(true); localStorage.setItem(guideSeenKey, '1'); };
  const load = async () => {
    const [inventory, journal, qr, planning, places] = await Promise.all([
      api<{assets:Asset[]}>('assets'), api<{checks:Check[]}>('checks'), api<{origins:string[]}>('qr-origins'), api<{plans:Plan[]}>('plans'), api<Locations>('locations')
    ]);
    setAssets(inventory.assets); setChecks(journal.checks); setOrigins(qr.origins); setPlans(planning.plans); setLocations(places);
  };
  useEffect(() => {
    const restore = async () => {
      try {
        const session = await api<{user:User}>('auth/session').catch(async error => {
          if (error.status === 401) return api<{user:User}>('auth/refresh', { method:'POST' });
          throw error;
        });
        setUser(session.user); await load();
        if (location.pathname === '/' && !new URLSearchParams(location.search).has('tab') && session.user.role !== 'admin') {
          history.replaceState({}, '', '/?tab=workspace'); setRoute({view:'workspace',id:''});
        }
      } catch { resetPrivate(); } finally { setLoading(false); }
    };
    void restore();
    const pop = () => setRoute(initialView());
    window.addEventListener('popstate', pop);
    window.addEventListener('campusasset:access-lost', resetPrivate);
    return () => { window.removeEventListener('popstate', pop); window.removeEventListener('campusasset:access-lost', resetPrivate); };
  }, []);
  useEffect(() => { if (user && localStorage.getItem(guideSeenKey) !== '1') setGuide(true); }, [user]);
  useEffect(() => {
    if (!user) return;
    const refreshAfterChange = () => { void load().catch(error => setMessage((error as Error).message)); };
    window.addEventListener('campusasset:data-changed', refreshAfterChange);
    return () => window.removeEventListener('campusasset:data-changed', refreshAfterChange);
  }, [user]);
  useEffect(() => {
    if (!user) return;
    if (user.role !== 'admin' && (route.view === 'admin' || route.view === 'accounts' || route.view === 'locations')) navigate('workspace');
  }, [user, route.view]);
  useEffect(() => {
    if (!user || route.view !== 'workspace') return;
    void api<{plans:Plan[]}>('plans').then(data => setPlans(data.plans)).catch(() => {});
  }, [user, route.view]);
  useEffect(() => {
    if (!user || route.view !== 'passport' || !route.id) return;
    let live = true;
    api<{asset:Asset;checks:Check[]}>(`assets/${encodeURIComponent(route.id)}`)
      .then(data => { if (live) setPassport(data); })
      .catch(error => { if (live) { setPassport(null); setMessage(error.message); if (error.status === 401 || error.status === 403) resetPrivate(); } });
    return () => { live = false; };
  }, [route, user]);
  useEffect(() => { if (route.view === 'assets') window.scrollTo(0, listScroll.current); }, [route.view]);
  const navigate = (view: View, id = '') => {
    if (route.view === 'assets') listScroll.current = window.scrollY;
    const path = view === 'passport' ? `/computer/${encodeURIComponent(id)}` : view === 'assets' ? '/' : `/?tab=${view}`;
    const apply = () => { history.pushState({}, '', path); setRoute({view,id}); setMessage(''); if (view !== 'assets') window.scrollTo(0,0); };
    const doc = document as Document & { startViewTransition?: (callback: () => void) => unknown };
    if (doc.startViewTransition && !reducedMotion()) doc.startViewTransition(() => { flushSync(apply); }); else apply();
  };
  const closeDrawer = () => { setDrawer(false); requestAnimationFrame(() => opener.current?.focus()); };
  useEffect(() => {
    if (!drawer) return;
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') closeDrawer(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [drawer]);
  useEffect(() => {
    if (!journalEditing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !journalBusy) {
        setJournalEditing(null);
        requestAnimationFrame(() => journalOpener.current?.focus());
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [journalEditing, journalBusy]);
  const rooms = useMemo(() => [...new Set(assets.map(item => item.room))].sort((a,b) => a.localeCompare(b,'kk',{numeric:true})), [assets]);
  const visible = assets.filter(item => (!room || item.room === room) && (!status || item.status === status) && (!search || [item.id, item.name, item.inventoryNo].some(field => (field || '').toLowerCase().includes(search.trim().toLowerCase()))));
  const lastChecks = useMemo(() => {
    const dates = new Map<string,string>();
    for (const item of checks) if (!dates.has(item.assetId)) dates.set(item.assetId,item.checkedAt);
    return dates;
  }, [checks]);
  const acceptSignIn = async (signedUser: User) => {
    setMessage(''); setUser(signedUser); await load();
    if (location.pathname === '/' && !new URLSearchParams(location.search).has('tab') && signedUser.role !== 'admin') {
      history.replaceState({}, '', '/?tab=workspace'); setRoute({view:'workspace',id:''});
    }
  };
  const sendCheck = async () => {
    if (!passport || sending) return;
    setSending(true); setMessage(''); setCheckError('');
    try {
      const {check} = await api<{check:Check}>(`assets/${encodeURIComponent(passport.asset.id)}/check`, {method:'POST', body:JSON.stringify({result,note,submissionId:submission.current})});
      setPassport(previous => previous ? {...previous, checks:[check,...previous.checks.filter(item => item.id !== check.id)]} : previous);
      setChecks(previous => [check,...previous.filter(item => item.id !== check.id)]);
      setNote(''); setResult(results[0]); setConfirmCheck(false); submission.current = crypto.randomUUID();
      setMessage('check.saved');
    } catch (error) { setCheckError((error as Error).message); }
    finally { setSending(false); }
  };
  const saveAsset = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!editing || assetSaving) return;
    const id = editing === 'new' ? '' : editing.id;
    setAssetSaving(true); setAssetError('');
    try {
      await api(`assets${id ? '/' + encodeURIComponent(id) : ''}`, {method:id ? 'PUT':'POST', body:JSON.stringify(assetDraft)});
      setEditing(null); await load(); setMessage('asset.saved');
    } catch (error) { setAssetError((error as Error).message); }
    finally { setAssetSaving(false); }
  };
  const deleteAsset = async () => {
    if (!editing || editing === 'new' || !confirm(t('asset.confirmDelete', { id: editing.id }))) return;
    try { await api(`assets/${encodeURIComponent(editing.id)}`, {method:'DELETE'}); setEditing(null); await load(); navigate('assets'); setMessage('asset.deleted'); }
    catch (error) { setMessage((error as Error).message); }
  };
  const openJournalEditor = (check: Check | 'new', opener: HTMLButtonElement) => {
    journalOpener.current = opener;
    setJournalEditing(check);
    setJournalError('');
    setJournalDraft(check === 'new'
      ? {assetId:assets[0]?.id || '',result:results[0],note:'',checkedAt:''}
      : {assetId:check.assetId,result:check.result,note:check.note || '',checkedAt:localDateTime(check.checkedAt)});
    journalSubmission.current = crypto.randomUUID();
  };
  const closeJournalEditor = () => {
    if (journalBusy) return;
    setJournalEditing(null);
    setJournalError('');
    requestAnimationFrame(() => journalOpener.current?.focus());
  };
  const changeJournalDraft = (change: Partial<JournalDraft>) => {
    setJournalDraft(previous => ({...previous,...change}));
    setJournalError('');
    journalSubmission.current = crypto.randomUUID();
  };
  const saveJournalCheck = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!journalEditing || user?.role !== 'admin' || journalBusy || !journalDraft.assetId) return;
    if (journalEditing === 'new' && !confirm(t('journal.confirmAdd', {id:journalDraft.assetId}))) return;
    setJournalBusy(true); setJournalError('');
    try {
      if (journalEditing === 'new') {
        await api<{check:Check}>(`assets/${encodeURIComponent(journalDraft.assetId)}/check`, {method:'POST',body:JSON.stringify({result:journalDraft.result,note:journalDraft.note,submissionId:journalSubmission.current})});
      } else {
        const changes: Record<string,string> = {result:journalDraft.result,note:journalDraft.note};
        if (journalDraft.assetId !== journalEditing.assetId) changes.assetId = journalDraft.assetId;
        if (journalDraft.checkedAt !== localDateTime(journalEditing.checkedAt)) changes.checkedAt = new Date(journalDraft.checkedAt).toISOString();
        await api<{check:Check}>(`checks/${encodeURIComponent(journalEditing.id)}`, {method:'PATCH',body:JSON.stringify(changes)});
      }
      await load();
      setPassport(null);
      setJournalEditing(null);
      setMessage(journalEditing === 'new' ? 'journal.created' : 'journal.saved');
      requestAnimationFrame(() => journalOpener.current?.focus());
    } catch (error) { setJournalError((error as Error).message); }
    finally { setJournalBusy(false); }
  };
  const deleteJournalCheck = async () => {
    if (!journalEditing || journalEditing === 'new' || user?.role !== 'admin' || journalBusy || !confirm(t('journal.confirmDelete', {id:journalEditing.id}))) return;
    setJournalBusy(true); setJournalError('');
    try {
      await api(`checks/${encodeURIComponent(journalEditing.id)}`, {method:'DELETE'});
      await load();
      setPassport(null);
      setJournalEditing(null);
      setMessage('journal.deleted');
      requestAnimationFrame(() => journalOpener.current?.focus());
    } catch (error) { setJournalError((error as Error).message); }
    finally { setJournalBusy(false); }
  };
  const signOut = () => {
    setMessage('');
    resetPrivate();
    history.replaceState({}, '', '/');
    setRoute({ view:'assets', id:'' });
    void api('auth/logout', { method:'POST' }).catch(() => setMessage('logout.failed'));
  };
  const guideButton = (className: string) => <button className={`${className}${guideSeen ? '' : ' pulse'}`} onClick={() => setGuide(true)} aria-label={t('guide.hint')}><Icon name="help" size={20}/><span>{t('guide.btn')}</span></button>;

  if (loading) return <main className="center"><p className="muted">{t('loading')}</p></main>;
  if (!user) return <Login onSignedIn={acceptSignIn} externalError={message}/>;

  const working = assets.filter(item => item.status === 'Жұмыс істейді').length;
  const repair = assets.filter(item => item.status === 'Жөндеу қажет').length;
  const retired = assets.filter(item => item.status === 'Қолданыста емес').length;
  const unchecked = assets.filter(item => !lastChecks.has(item.id)).length;
  const percent = (count: number) => assets.length ? Math.round(count * 100 / assets.length) : 0;
  const activeFilters = (room ? 1 : 0) + (status ? 1 : 0);
  const shown = checks.filter(item => { const day = toIso(new Date(item.checkedAt)); return (!from || day >= from) && (!to || day <= to); });
  const print = async (target: PrintTarget) => {
    try {
      let qrSrc = '';
      if (target === 'qr') {
        if (!passport || passport.asset.id !== route.id) return;
        const response = await fetch(`/api/assets/${encodeURIComponent(passport.asset.id)}/qr.png`, { credentials:'same-origin', cache:'no-store' });
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) window.dispatchEvent(new Event('campusasset:access-lost'));
          throw new Error(`${response.status} ${response.statusText}`);
        }
        qrSrc = URL.createObjectURL(await response.blob());
        printQrUrl.current = qrSrc;
        await new Promise<void>((resolve, reject) => {
          const image = new Image();
          image.onload = () => resolve();
          image.onerror = () => reject(new Error(t('print.qrLoadFailed')));
          image.src = qrSrc;
        });
      }
      flushSync(() => { setPrintQrSrc(qrSrc); setPrintTarget(target); });
      const cleanup = () => {
        setPrintTarget(null);
        setPrintQrSrc('');
        if (printQrUrl.current) URL.revokeObjectURL(printQrUrl.current);
        printQrUrl.current = '';
      };
      window.addEventListener('afterprint', cleanup, { once:true });
      window.print();
    } catch (error) {
      setPrintTarget(null);
      setPrintQrSrc('');
      if (printQrUrl.current) URL.revokeObjectURL(printQrUrl.current);
      printQrUrl.current = '';
      setMessage(t('print.failed', { e: (error as Error).message }));
    }
  };
  const nameOf = (id: string) => assets.find(item => item.id === id)?.name;
  const admin = user.role === 'admin';
  const canCheck = user.role !== 'employee';
  const tabs: { view: View; label: string; icon: string; current: boolean }[] = [
    ...(!admin ? [{ view:'workspace' as View, label:t('nav.workspace'), icon:'archive', current: route.view === 'workspace' }] : []),
    { view:'assets', label:t('nav.assets'), icon:'archive', current: route.view === 'assets' || route.view === 'passport' },
    { view:'scanner', label:t('nav.scanner'), icon:'scan', current: route.view === 'scanner' },
    { view:'journal', label:t('nav.journal'), icon:'journal', current: route.view === 'journal' },
    { view:'planning', label:t('nav.planning'), icon:'calendar', current: route.view === 'planning' },
    ...(admin ? [{ view:'admin' as View, label:t('nav.admin'), icon:'shield', current: route.view === 'admin' }, { view:'locations' as View, label:t('nav.locations'), icon:'building', current: route.view === 'locations' }, { view:'accounts' as View, label:t('nav.accounts'), icon:'user', current: route.view === 'accounts' }] : [])
  ];
  const equipment = (asset: Asset) => [
    { icon:'cpu', name:t('part.system'), model: asset.cpu, serial: asset.systemSerial },
    { icon:'monitor', name:t('part.monitor'), model: asset.monitor, serial: asset.monitorSerial },
    { icon:'keyboard', name:t('part.keyboard'), model: asset.keyboard, serial: asset.keyboardSerial },
    { icon:'mouse', name:t('part.mouse'), model: asset.mouse, serial: asset.mouseSerial }
  ].filter(part => part.model || part.serial);
  const openEditor = (asset: Asset | 'new') => { setAssetError(''); setEditing(asset); setAssetDraft(asset === 'new' ? { status: statuses[0] } : { ...asset, roomId: asset.roomId ?? '' } as unknown as Record<string,string>); };
  const roomLabel = (asset: Asset) => `${t('room', { n: asset.room })}${asset.floor !== null && asset.floor !== undefined ? ` · ${t('floor.label', { n: asset.floor })}` : ''}${asset.building ? ` · ${asset.building}` : ''}`;
  const chipFilters = <>
    <p className="eyebrow-label">{t('filters.rooms')}</p>
    <div className="chip-row"><button className="fchip" aria-pressed={!room} onClick={() => setRoom('')}>{t('filters.all')} <span>{assets.length}</span></button>{rooms.map(item => <button key={item} className="fchip" aria-pressed={room === item} onClick={() => setRoom(item)}>№ {item} <span>{assets.filter(asset => asset.room === item).length}</span></button>)}</div>
    <p className="eyebrow-label">{t('filters.status')}</p>
    <div className="chip-row"><button className="fchip" aria-pressed={!status} onClick={() => setStatus('')}>{t('filters.allStatus')}</button>{statuses.map(item => <button key={item} className="fchip" aria-pressed={status === item} onClick={() => setStatus(item)}><i className={`dot ${statusTone(item)}`}/>{value(item)}</button>)}</div>
  </>;
  const parts = passport ? equipment(passport.asset) : [];
  return <div className="shell" lang={lang}>
    <header className="top"><div className="brand-block"><span className="logo"><Icon name="archive" size={22}/></span><strong className="brand">Qural-Zhabdyq Center</strong></div>
      <div className="top-tools">{guideButton('guide-btn')}<LangSwitch/><ThemeToggle/><button className="ghost icon logout" onClick={signOut} aria-label={t('logout')}><Icon name="logout" size={20}/></button></div></header>
    <div className="body">
      <aside className="sidebar" aria-label={t('nav.main')}>
        <div className="brand-block side-brand"><span className="logo"><Icon name="archive" size={22}/></span><div><strong className="brand">Qural-Zhabdyq Center</strong><small>{t('brand.sub')}</small></div></div>
        <p className="eyebrow-label">{t('nav.inventory')}</p>
        <nav>{tabs.map(tab => <button key={tab.view} className="side-link" aria-current={tab.current ? 'page' : undefined} onClick={() => navigate(tab.view)}><Icon name={tab.icon}/><span>{tab.label}</span>{tab.view === 'admin' && <em>ADMIN</em>}</button>)}</nav>
        <div className="side-foot">
          {guideButton('guide-btn wide-guide')}
          <div className="lang-row"><LangSwitch/><ThemeToggle/></div>
          <div className="profile"><span className="avatar" aria-hidden="true">{initials(user.name) || <Icon name="user" size={18}/>}</span><div className="account"><strong title={user.email}>{user.name}</strong><small>{t('role.' + user.role)}</small></div><button className="ghost icon logout" onClick={signOut} aria-label={t('logout')} title={t('logout')}><Icon name="logout" size={20}/></button></div>
        </div>
      </aside>
      <main className="content">{message && <p role="status" className="message"><Icon name="check" size={18}/><span>{t(message)}</span></p>}
      {route.view === 'workspace' && user.role !== 'admin' && <Workspace role={user.role} name={user.name} assets={assets} plans={plans} onOpenPassport={id => navigate('passport', id)} onOpenScanner={() => navigate('scanner')} onOpenPlanning={() => navigate('planning')} onOpenJournal={() => navigate('journal')}/>}
      {route.view === 'assets' && <section className="page"><div className="heading"><div><span className="eyebrow">{t('assets.total', { n: assets.length })}</span><h1>{t('assets.title')}</h1></div><div className="head-actions"><button className="secondary" onClick={() => void print('assets')}><Icon name="print" size={18}/>{t('print.assets')}</button>{admin && <button className="secondary desktop-only" onClick={() => openEditor('new')}><Icon name="plus" size={18}/>{t('assets.add')}</button>}<button className="primary desktop-only" onClick={() => navigate('scanner')}><Icon name="scan" size={18}/>{t('assets.quickScan')}</button></div></div>
        <div className="kpis"><Kpi label={t('kpi.active')} value={working} hint={`/ ${percent(working)}%`} tone="ok" icon="check" percent={percent(working)}/><Kpi label={t('kpi.repair')} value={repair} hint={t('unit.units')} tone="warn" icon="wrench" percent={percent(repair)}/><Kpi label={t('kpi.unchecked')} value={unchecked} hint={t('unit.items')} tone="bad" icon="clock" percent={percent(unchecked)}/><Kpi label={t('kpi.retired')} value={retired} hint={t('unit.act')} tone="off" icon="ban" percent={percent(retired)}/></div>
        <div className="panel toolbar"><div className="filters"><label className="search"><span className="sr">{t('search.aria')}</span><Icon name="search"/><input value={search} onChange={event => setSearch(event.target.value)} type="search" placeholder={t('search.ph')} aria-label={t('search.aria')}/></label><button className="secondary mobile-only" ref={opener} onClick={() => setDrawer(true)}><Icon name="filter" size={18}/>{t('filters')}{activeFilters > 0 && <span className="count">{activeFilters}</span>}</button></div><div className="desktop-only">{chipFilters}</div></div>
        <p className="muted result-line">{t('result.line', { a: visible.length, b: assets.length })}</p>
        <div className="cards">{visible.map(item => <button className="asset-card" key={item.id} onClick={() => navigate('passport',item.id)}><span className="card-icon"><Icon name="monitor" size={22}/></span><span className="card-body"><span className="card-top"><span className="mono">{item.id}</span><Chip value={item.status}/></span><strong>{item.name}</strong><span className="meta"><span>{roomLabel(item)}</span><span><Icon name="clock" size={14}/> {t('checkedOn', { d: date(lastChecks.get(item.id)) })}</span></span></span><span className="card-go"><Icon name="chevron"/></span></button>)}</div>
        {!visible.length && <div className="empty panel"><Icon name="search" size={28}/><p>{t('notFound')}</p></div>}
      </section>}
      {route.view === 'scanner' && <Scanner origins={origins} open={id => navigate('passport',id)}/>}
      {route.view === 'journal' && <section className="page"><div className="heading"><div><span className="eyebrow">{t('journal.total', { n: shown.length })}</span><h1>{t('journal.title')}</h1></div><div className="head-actions">{admin && <button className="primary" disabled={!assets.length} onClick={event => openJournalEditor('new',event.currentTarget)}><Icon name="plus" size={18}/>{t('journal.add')}</button>}<button className="secondary" onClick={() => void print('journal')}><Icon name="print" size={18}/>{t('print.journal')}</button></div></div><div className="panel date-filter" role="group" aria-label={t('journal.period')}><DatePicker label={t('cal.from')} value={from} max={to || undefined} onChange={setFrom}/><DatePicker label={t('cal.to')} value={to} min={from || undefined} onChange={setTo}/>{(from || to) && <button className="ghost" onClick={() => { setFrom(''); setTo(''); }}>{t('clear')}</button>}</div><div className="cards journal">{shown.map(item => <article className="panel check-card" key={item.id}><div className="check-top"><span className="date"><Icon name="journal" size={16}/>{date(item.checkedAt)}</span><Chip value={item.result}/></div><strong>{nameOf(item.assetId) || item.assetId}</strong><span className="mono">#{item.assetId}</span><div className="inspector"><span className="avatar sm">{initials(item.inspector)}</span><span>{t('journal.by')} <b>{item.inspector}</b></span></div>{item.note && <p className="note">«{item.note}»</p>}<div className="journal-card-actions"><button className="link" onClick={() => navigate('passport',item.assetId)}>{t('journal.view')} <Icon name="chevron" size={16}/></button>{admin && <button className="secondary" onClick={event => openJournalEditor(item,event.currentTarget)}><Icon name="edit" size={16}/>{t('journal.edit')}</button>}</div></article>)}</div>{!shown.length && <div className="empty panel"><Icon name="journal" size={28}/><p>{checks.length ? t('journal.noMatch') : t('journal.empty')}</p></div>}</section>}
      {route.view === 'planning' && <Planning admin={admin} assets={assets} onOpenPassport={id => navigate('passport', id)}/>}
      {route.view === 'passport' && <section className="page passport"><button className="ghost back" onClick={() => navigate('assets')}><Icon name="back" size={18}/>{t('passport.back')}</button>{passport?.asset.id === route.id ? <><div className="panel passport-head"><div><div className="head-line"><span className="mono">#{passport.asset.id}</span><span className="chip off">{t('passport.tag')}</span></div><h1>{passport.asset.name}</h1><p className="muted">{roomLabel(passport.asset)}</p></div><div className="head-side"><Chip value={passport.asset.status}/>{admin && <button className="secondary" onClick={() => openEditor(passport.asset)}><Icon name="edit" size={18}/>{t('passport.edit')}</button>}</div></div>
        <div className="detail-grid"><div className="stack">{parts.length > 0 && <section className="panel"><h2>{t('passport.parts')}</h2><ul className="parts">{parts.map(part => <li key={part.name}><span className="part-icon"><Icon name={part.icon}/></span><div><strong>{part.name}</strong><span>{part.model || '—'}</span></div><code>{part.serial ? `S/N: ${part.serial}` : '—'}</code></li>)}</ul></section>}
          <section className="panel"><h2>{t('passport.reg')}</h2><dl>{(['id','room','building','inventoryNo','status','notes'] as (keyof Asset)[]).map(key => <div key={key}><dt>{t('f.' + key)}</dt><dd className={key === 'id' || key === 'inventoryNo' ? 'mono' : undefined}>{key === 'status' ? value(passport.asset.status) : passport.asset[key] || '—'}</dd></div>)}</dl></section></div>
          <div className="stack"><section className="panel qr-card"><img className="qr" src={`/api/assets/${encodeURIComponent(passport.asset.id)}/qr.png`} alt={t('passport.qrAlt')} /><div><strong>{t('passport.qr')}</strong><p className="muted">{t('passport.qrSub')}</p><span className="mono">{passport.asset.id}</span></div><button className="secondary print-qr-button" onClick={() => void print('qr')}><Icon name="print" size={18}/>{t('print.qr')}</button></section>
            {canCheck && <section className="panel check-form"><h2>{t('check.title')}</h2><div className="field"><span>{t('check.result')}</span><Select label={t('check.result')} value={result} options={results.map(item => ({ value: item, label: value(item) }))} onChange={next => {setResult(next); submission.current=crypto.randomUUID();}}/></div><label>{t('check.note')}<textarea value={note} onChange={event => {setNote(event.target.value); submission.current=crypto.randomUUID();}} maxLength={500} placeholder={t('check.notePh')}/></label><button className="primary wide" onClick={() => setConfirmCheck(true)}><Icon name="check" size={18}/>{t('check.review')}</button></section>}
            <section className="panel"><h2>{t('check.history')}</h2>{passport.checks.length ? <ol className="timeline">{passport.checks.map(item => <li key={item.id}><div className="tl-top"><strong>{value(item.result)}</strong><span className="muted">{date(item.checkedAt)}</span></div><span className="muted">{t('journal.by')} {item.inspector}</span>{item.note && <p>{item.note}</p>}</li>)}</ol> : <p className="muted">{t('check.noHistory')}</p>}</section></div></div>
        </> : <p className="muted">{t('passport.loading')}</p>}</section>}
      {route.view === 'accounts' && admin && <Accounts currentUserId={user.id}/>}
      {route.view === 'locations' && admin && <LocationsPage locations={locations} onChanged={load}/>}
      {route.view === 'admin' && admin && <section className="page"><div className="heading"><div><span className="eyebrow dark">{t('admin.mode')}</span><h1>{t('admin.title')}</h1><p className="muted">{t('admin.lead')}</p></div><div className="head-actions"><button className="secondary" onClick={() => navigate('journal')}><Icon name="journal" size={18}/>{t('nav.journal')}</button></div></div>
        <div className="kpis"><Kpi label={t('kpi.total')} value={assets.length} hint={t('unit.units')} tone="info" icon="archive"/><Kpi label={t('kpi.active')} value={working} hint={`/ ${percent(working)}%`} tone="ok" icon="check" percent={percent(working)}/><Kpi label={t('kpi.attention')} value={repair + unchecked} hint={t('unit.units')} tone="bad" icon="warning"/><Kpi label={t('kpi.records')} value={checks.length} hint={t('unit.checks')} tone="info" icon="journal"/></div>
        <section className="panel"><div className="admin-bar"><h2>{t('admin.list')}</h2><div className="head-actions"><button className="secondary" onClick={() => navigate('locations')}><Icon name="building" size={18}/>{t('nav.locations')}</button><button className="secondary" onClick={() => navigate('accounts')}><Icon name="user" size={18}/>{t('nav.accounts')}</button><button className="secondary" onClick={() => void print('assets')}><Icon name="print" size={18}/>{t('print.assets')}</button><button className="secondary" onClick={() => void downloadExcel().catch(error => setMessage(error.message))}><Icon name="download" size={18}/>{t('admin.csv')}</button><button className="primary" onClick={() => openEditor('new')}><Icon name="plus" size={18}/>{t('admin.addNew')}</button></div></div>
          <div className="admin-mobile-cards">{assets.map(item => <button className="asset-card" key={item.id} onClick={() => navigate('passport',item.id)}><span className="card-body"><span className="card-top"><span className="mono">{item.id}</span><Chip value={item.status}/></span><strong>{item.name}</strong><span className="meta"><span>{roomLabel(item)}</span><span><Icon name="clock" size={14}/> {t('checkedOn', { d: date(lastChecks.get(item.id)) })}</span></span></span><span className="card-go"><Icon name="chevron"/></span></button>)}</div>
          <div className="table-wrap"><table><thead><tr><th>{t('admin.colCode')}</th><th>{t('f.name')}</th><th>{t('f.room')}</th><th>{t('admin.colLast')}</th><th>{t('admin.colStatus')}</th><th><span className="sr">{t('admin.colAction')}</span></th></tr></thead><tbody>{assets.map(item => <tr key={item.id}><td className="mono">#{item.id}</td><td><strong>{item.name}</strong></td><td>№ {item.room}{item.building ? <small>{item.building}</small> : null}</td><td>{date(lastChecks.get(item.id))}</td><td><Chip value={item.status}/></td><td><button className="ghost" onClick={() => navigate('passport',item.id)}>{t('admin.passport')} <Icon name="chevron" size={16}/></button></td></tr>)}</tbody></table></div>
          {!assets.length && <p className="muted pad">{t('admin.none')}</p>}</section></section>}
      </main></div>
    <nav className="bottom-nav" aria-label={t('nav.main')}>{!admin && <button aria-current={route.view === 'workspace' ? 'page':undefined} onClick={() => navigate('workspace')}><Icon name="archive" size={24}/><span>{t('nav.workspaceShort')}</span></button>}<button aria-current={route.view === 'assets' || route.view === 'passport' ? 'page':undefined} onClick={() => navigate('assets')}><Icon name="archive" size={24}/><span>{t('nav.assetsShort')}</span></button><button className="fab" aria-current={route.view === 'scanner' ? 'page':undefined} onClick={() => navigate('scanner')}><span className="fab-icon"><Icon name="scan" size={28}/></span><span>{t('nav.scanner')}</span></button><button aria-current={route.view === 'journal' ? 'page':undefined} onClick={() => navigate('journal')}><Icon name="journal" size={24}/><span>{t('nav.journal')}</span></button><button aria-current={route.view === 'planning' ? 'page':undefined} onClick={() => navigate('planning')}><Icon name="calendar" size={24}/><span>{t('nav.planningShort')}</span></button>{admin && <button className="admin-nav" aria-current={route.view === 'admin' ? 'page':undefined} onClick={() => navigate('admin')}><Icon name="shield" size={24}/><span>{t('nav.adminShort')}</span></button>}</nav>
    <Presence show={drawer}>{() => <div className="drawer-backdrop" onMouseDown={event => {if (event.target === event.currentTarget) closeDrawer();}}><section className="drawer" role="dialog" aria-modal="true" aria-label={t('filters')}><div className="drawer-handle" onTouchStart={event => {drawerStart.current=event.touches[0].clientY;}} onTouchEnd={event => {if (drawerStart.current !== null && event.changedTouches[0].clientY - drawerStart.current > 65) closeDrawer(); drawerStart.current=null;}}><span/></div><div className="heading sheet-head"><h2><Icon name="filter" size={22}/>{t('filters')}</h2><button className="ghost icon" onClick={closeDrawer} aria-label={t('close')}><Icon name="close"/></button></div>{chipFilters}<div className="actions two"><button className="secondary" onClick={() => { setRoom(''); setStatus(''); }}>{t('clear')}</button><button className="primary" onClick={closeDrawer}>{t('apply')}</button></div></section></div>}</Presence>
    <Presence show={confirmCheck && !!passport}>{() => passport && <div className="modal-backdrop"><section className="modal sheet" role="dialog" aria-modal="true" aria-label={t('confirm.title')}><div className="drawer-handle"><span/></div><div className="heading sheet-head"><div className="sheet-title"><span className="part-icon"><Icon name="shield"/></span><div><h2>{t('confirm.title')}</h2><p className="muted">{t('confirm.sub')}</p></div></div></div>
      <dl className="summary"><div><dt>{t('confirm.code')}</dt><dd className="mono">#{passport.asset.id}</dd></div><div><dt>{t('confirm.name')}</dt><dd>{passport.asset.name}</dd></div><div><dt>{t('confirm.place')}</dt><dd>{t('room', { n: passport.asset.room })}</dd></div><div><dt>{t('confirm.result')}</dt><dd><Chip value={result}/></dd></div></dl><p className="quote"><span className="muted">{t('confirm.note')}</span> {note ? `«${note}»` : '—'}</p>
      {checkError && <p role="alert" className="error"><Icon name="warning" size={18}/><span>{t('check.fail', {e:t(checkError)})}</span></p>}<div className="actions two"><button className="secondary" onClick={() => setConfirmCheck(false)} disabled={sending}>{t('confirm.edit')}</button><button className="primary" onClick={() => void sendCheck()} disabled={sending}>{sending ? t('confirm.sending') : t('confirm.ok')}</button></div></section></div>}</Presence>
    <Presence show={!!journalEditing && admin}>{() => journalEditing && <div className="modal-backdrop journal-edit-backdrop" onMouseDown={event => {if (event.target === event.currentTarget) closeJournalEditor();}}><section className="modal sheet journal-edit-modal" role="dialog" aria-modal="true" aria-labelledby="journal-edit-title"><div className="drawer-handle"><span/></div><div className="heading sheet-head"><h2 id="journal-edit-title">{t(journalEditing === 'new' ? 'journal.addTitle' : 'journal.editTitle')}</h2><button type="button" className="ghost icon" onClick={closeJournalEditor} disabled={journalBusy} aria-label={t('close')}><Icon name="close"/></button></div><form onSubmit={event => void saveJournalCheck(event)}>
      <label>{t('journal.asset')}<select value={journalDraft.assetId} onChange={event => changeJournalDraft({assetId:event.target.value})} required disabled={journalBusy} autoFocus>{journalEditing !== 'new' && !assets.some(item => item.id === journalDraft.assetId) && <option value={journalDraft.assetId}>{journalDraft.assetId}</option>}{assets.map(item => <option key={item.id} value={item.id}>{item.id} · {item.name}</option>)}</select></label>
      <div className="field"><span>{t('check.result')}</span><Select label={t('check.result')} value={journalDraft.result} options={results.map(item => ({value:item,label:value(item)}))} onChange={next => changeJournalDraft({result:next})}/></div>
      {journalEditing !== 'new' && <label>{t('journal.checkedAt')}<input type="datetime-local" value={journalDraft.checkedAt} onChange={event => changeJournalDraft({checkedAt:event.target.value})} required disabled={journalBusy}/></label>}
      <label>{t('journal.note')}<textarea value={journalDraft.note} onChange={event => changeJournalDraft({note:event.target.value})} maxLength={500} disabled={journalBusy}/></label>
      {journalError && <p className="error" role="alert">{t('journal.error', {e:t(journalError)})}</p>}
      <div className="journal-edit-actions">{journalEditing !== 'new' && <button type="button" className="danger" onClick={() => void deleteJournalCheck()} disabled={journalBusy}>{t('journal.delete')}</button>}<button type="button" className="secondary" onClick={closeJournalEditor} disabled={journalBusy}>{t('journal.cancel')}</button><button type="submit" className="primary" disabled={journalBusy}>{journalBusy ? t('journal.saving') : t('journal.save')}</button></div>
    </form></section></div>}</Presence>
    <Presence show={!!editing && admin}>{() => editing && <AssetEditor editing={editing} draft={assetDraft} rooms={rooms} locations={locations} setDraft={setAssetDraft} onClose={() => setEditing(null)} onSave={saveAsset} onDelete={() => void deleteAsset()} error={assetError} saving={assetSaving}/>}</Presence>
    <Presence show={guide}>{() => <Guide onClose={closeGuide}/>}</Presence>
    {printTarget && <PrintSheet target={printTarget} assets={printTarget === 'assets' ? route.view === 'admin' ? assets : visible : assets} checks={shown} asset={passport?.asset || null} qrSrc={printQrSrc} lastChecks={lastChecks}/>}
  </div>;
}
