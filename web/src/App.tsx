import { useEffect, useMemo, useRef, useState } from 'react';
import { api, downloadCsv, type Asset, type Check, type User } from './api';
import { Scanner } from './Scanner';

type View = 'assets' | 'scanner' | 'journal' | 'passport' | 'admin';
const assetFields: (keyof Asset)[] = ['id','name','room','building','inventoryNo','status','notes','cpu','systemSerial','monitor','monitorSerial','keyboard','keyboardSerial','mouse','mouseSerial'];
const labels: Record<string,string> = { id:'Код', name:'Атауы', room:'Кабинет', building:'Корпус', inventoryNo:'Түгендеу нөмірі', status:'Жағдайы', notes:'Ескерту', cpu:'Процессор', systemSerial:'Жүйелік блоктың сериялық нөмірі', monitor:'Монитор', monitorSerial:'Монитордың сериялық нөмірі', keyboard:'Пернетақта', keyboardSerial:'Пернетақтаның сериялық нөмірі', mouse:'Тінтуір', mouseSerial:'Тінтуірдің сериялық нөмірі' };
const results = ['Сәйкес','Ақау анықталды','Құрылғы жетіспейді'];
const statuses = ['Жұмыс істейді','Жөндеу қажет','Қолданыста емес'];
const date = (value?: string) => value ? new Intl.DateTimeFormat('kk-KZ', { dateStyle:'short', timeStyle:'short' }).format(new Date(value)) : '—';
const initialView = (): { view: View; id: string } => {
  const match = /^\/computer\/([A-Za-z0-9-]{3,40})\/?$/.exec(location.pathname);
  if (match) return { view:'passport', id:match[1].toUpperCase() };
  const tab = new URLSearchParams(location.search).get('tab');
  return { view: tab === 'scanner' || tab === 'journal' || tab === 'admin' ? tab : 'assets', id:'' };
};

const iconPaths: Record<string,string> = {
  archive:'M3 5h18v4H3z|M5 9v10h14V9|M10 13h4', scan:'M8 3H5a2 2 0 0 0-2 2v3|M16 3h3a2 2 0 0 1 2 2v3|M3 16v3a2 2 0 0 0 2 2h3|M21 16v3a2 2 0 0 1-2 2h-3|M3 12h18',
  journal:'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z|M9 8h6|M9 12h6|M9 16h4', shield:'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z|M9 12l2 2 4-4',
  plus:'M12 5v14|M5 12h14', download:'M12 3v12|M8 11l4 4 4-4|M4 20h16', search:'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z|M16 16l4 4',
  filter:'M4 7h10|M18 7h2|M4 17h2|M10 17h10|M14 5v4|M6 15v4', chevron:'M9 6l6 6-6 6', back:'M20 12H5|M11 6l-6 6 6 6', close:'M6 6l12 12|M18 6L6 18',
  edit:'M14 5l5 5|M4 20l5-1L21 7l-4-4L5 15z', monitor:'M3 5h18v12H3z|M12 17v4|M8 21h8', keyboard:'M2 6h20v12H2z|M6 10h1|M10 10h1|M14 10h1|M18 10h1|M7 14h10',
  mouse:'M6 9a6 6 0 0 1 12 0v6a6 6 0 0 1-12 0z|M12 6v4', cpu:'M7 7h10v10H7z|M9 3v4|M15 3v4|M9 17v4|M15 17v4|M3 9h4|M3 15h4|M17 9h4|M17 15h4',
  check:'M5 12l4 4 10-10', warning:'M12 4l9 16H3z|M12 10v4|M12 17h.01', logout:'M9 4H5v16h4|M16 8l4 4-4 4|M20 12H9', user:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M4 21a8 8 0 0 1 16 0',
  clock:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z|M12 7v5l3 2', wrench:'M14 6a4 4 0 0 0 5 5l-9 9a2 2 0 0 1-3-3l9-9z', ban:'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z|M6 6l12 12'
};
function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{iconPaths[name].split('|').map(d => <path key={d} d={d}/>)}</svg>;
}
const statusTone = (value: string) => value === 'Жұмыс істейді' || value === 'Сәйкес' ? 'ok' : value === 'Жөндеу қажет' || value === 'Ақау анықталды' ? 'warn' : value === 'Қолданыста емес' || value === 'Құрылғы жетіспейді' ? 'bad' : 'off';
const Chip = ({ value }: { value: string }) => <span className={`chip ${statusTone(value)}`}>{value}</span>;
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
function Kpi({ label, value, hint, tone, icon, percent }: { label: string; value: number; hint: string; tone: string; icon: string; percent?: number }) {
  return <article className={`kpi ${tone}`}><div className="kpi-top"><span>{label}</span><span className="kpi-icon"><Icon name={icon} size={18}/></span></div><strong>{value}<small>{hint}</small></strong>{percent !== undefined && <div className="bar"><i style={{width:`${percent}%`}}/></div>}</article>;
}

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [route, setRoute] = useState(initialView);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [checks, setChecks] = useState<Check[]>([]);
  const [passport, setPassport] = useState<{asset:Asset;checks:Check[]} | null>(null);
  const [origins, setOrigins] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [room, setRoom] = useState('');
  const [status, setStatus] = useState('');
  const [drawer, setDrawer] = useState(false);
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

  const resetPrivate = () => { setUser(null); setAssets([]); setChecks([]); setPassport(null); setOrigins([]); setConfirmCheck(false); };
  const load = async () => {
    const [inventory, journal, qr] = await Promise.all([
      api<{assets:Asset[]}>('assets'), api<{checks:Check[]}>('checks'), api<{origins:string[]}>('qr-origins')
    ]);
    setAssets(inventory.assets); setChecks(journal.checks); setOrigins(qr.origins);
  };
  useEffect(() => {
    const restore = async () => {
      try {
        const session = await api<{user:User}>('auth/session').catch(async error => {
          if (error.status === 401) return api<{user:User}>('auth/refresh', { method:'POST' });
          throw error;
        });
        setUser(session.user); await load();
      } catch { resetPrivate(); } finally { setLoading(false); }
    };
    void restore();
    const pop = () => setRoute(initialView());
    window.addEventListener('popstate', pop);
    window.addEventListener('campusasset:access-lost', resetPrivate);
    return () => { window.removeEventListener('popstate', pop); window.removeEventListener('campusasset:access-lost', resetPrivate); };
  }, []);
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
    history.pushState({}, '', path); setRoute({view,id}); setMessage('');
    if (view !== 'assets') window.scrollTo(0,0);
  };
  const closeDrawer = () => { setDrawer(false); requestAnimationFrame(() => opener.current?.focus()); };
  useEffect(() => {
    if (!drawer) return;
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') closeDrawer(); };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [drawer]);
  const rooms = useMemo(() => [...new Set(assets.map(item => item.room))].sort((a,b) => a.localeCompare(b,'kk',{numeric:true})), [assets]);
  const visible = assets.filter(item => (!room || item.room === room) && (!status || item.status === status) && (!search || [item.id, item.name, item.inventoryNo].some(value => (value || '').toLowerCase().includes(search.trim().toLowerCase()))));
  const lastChecks = useMemo(() => {
    const dates = new Map<string,string>();
    for (const item of checks) if (!dates.has(item.assetId)) dates.set(item.assetId,item.checkedAt);
    return dates;
  }, [checks]);
  const signIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setMessage('');
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    try { const session = await api<{user:User}>('auth/login', { method:'POST', body:JSON.stringify(values) }); setUser(session.user); form.reset(); await load(); }
    catch (error) { setMessage((error as Error).message); }
  };
  const sendCheck = async () => {
    if (!passport || sending) return;
    setSending(true); setMessage(''); setCheckError('');
    try {
      const {check} = await api<{check:Check}>(`assets/${encodeURIComponent(passport.asset.id)}/check`, {method:'POST', body:JSON.stringify({result,note,submissionId:submission.current})});
      setPassport(previous => previous ? {...previous, checks:[check,...previous.checks.filter(item => item.id !== check.id)]} : previous);
      setChecks(previous => [check,...previous.filter(item => item.id !== check.id)]);
      setNote(''); setResult(results[0]); setConfirmCheck(false); submission.current = crypto.randomUUID();
      setMessage('Тексеру журналға жазылды.');
    } catch (error) { setCheckError(`Тексеру әлі жазылғаны расталмады: ${(error as Error).message} Қайта жіберуге болады.`); }
    finally { setSending(false); }
  };
  const saveAsset = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!editing) return;
    const id = editing === 'new' ? '' : editing.id;
    try {
      await api(`assets${id ? '/' + encodeURIComponent(id) : ''}`, {method:id ? 'PUT':'POST', body:JSON.stringify(assetDraft)});
      setEditing(null); await load(); setMessage('Жабдық сақталды.');
    } catch (error) { setMessage((error as Error).message); }
  };
  const deleteAsset = async () => {
    if (!editing || editing === 'new' || !confirm(`${editing.id} жабдығын өшіруді растаңыз.`)) return;
    try { await api(`assets/${encodeURIComponent(editing.id)}`, {method:'DELETE'}); setEditing(null); await load(); navigate('assets'); setMessage('Жабдық тізімнен өшірілді.'); }
    catch (error) { setMessage((error as Error).message); }
  };
  if (loading) return <main className="center"><p className="muted">Жүктелуде…</p></main>;
  if (!user) return <main className="center login-bg"><div className="login-wrap">
    <div className="login-brand"><span className="logo"><Icon name="archive" size={28}/></span><strong>Qural-Zhabdyq Center</strong><span className="chip off">Университет қоры</span></div>
    <form className="panel login" onSubmit={signIn}><h1>Жүйеге кіру</h1><p className="muted">Университет жабдықтарын есепке алу жүйесі. Паспорттар мен журналды ашу үшін тіркелгіңізбен кіріңіз.</p>
      {message && <p role="alert" className="error"><Icon name="warning" size={18}/><span>{message}</span></p>}
      <label>Электрондық пошта<input type="email" name="email" required autoComplete="username" placeholder="name@univ.edu.kz" /></label>
      <label>Құпиясөз<input type="password" name="password" required autoComplete="current-password" /></label>
      <button className="primary wide">Жүйеге кіру</button></form>
    <p className="login-foot">Университеттің ресми жабдықтарды есепке алу жүйесі</p></div></main>;
  const working = assets.filter(item => item.status === 'Жұмыс істейді').length;
  const repair = assets.filter(item => item.status === 'Жөндеу қажет').length;
  const retired = assets.filter(item => item.status === 'Қолданыста емес').length;
  const unchecked = assets.filter(item => !lastChecks.has(item.id)).length;
  const percent = (count: number) => assets.length ? Math.round(count * 100 / assets.length) : 0;
  const activeFilters = (room ? 1 : 0) + (status ? 1 : 0);
  const nameOf = (id: string) => assets.find(item => item.id === id)?.name;
  const admin = user.role === 'admin';
  const tabs: { view: View; label: string; icon: string; current: boolean }[] = [
    { view:'assets', label:'Жабдықтар тізімі', icon:'archive', current: route.view === 'assets' || route.view === 'passport' },
    { view:'scanner', label:'Сканерлеу', icon:'scan', current: route.view === 'scanner' },
    { view:'journal', label:'Тексеру журналы', icon:'journal', current: route.view === 'journal' },
    ...(admin ? [{ view:'admin' as View, label:'Әкімшілік панель', icon:'shield', current: route.view === 'admin' }] : [])
  ];
  const equipment = (asset: Asset) => [
    { icon:'cpu', name:'Жүйелік блок', model: asset.cpu, serial: asset.systemSerial },
    { icon:'monitor', name:'Монитор', model: asset.monitor, serial: asset.monitorSerial },
    { icon:'keyboard', name:'Пернетақта', model: asset.keyboard, serial: asset.keyboardSerial },
    { icon:'mouse', name:'Тінтуір', model: asset.mouse, serial: asset.mouseSerial }
  ];
  const openEditor = (asset: Asset | 'new') => { setEditing(asset); setAssetDraft(asset === 'new' ? { status: statuses[0] } : { ...asset }); };
  const chipFilters = <>
    <p className="eyebrow-label">Кабинеттер</p>
    <div className="chip-row"><button className="fchip" aria-pressed={!room} onClick={() => setRoom('')}>Барлығы <span>{assets.length}</span></button>{rooms.map(value => <button key={value} className="fchip" aria-pressed={room === value} onClick={() => setRoom(value)}>№ {value} <span>{assets.filter(item => item.room === value).length}</span></button>)}</div>
    <p className="eyebrow-label">Жағдайы бойынша</p>
    <div className="chip-row"><button className="fchip" aria-pressed={!status} onClick={() => setStatus('')}>Барлық жағдай</button>{statuses.map(value => <button key={value} className="fchip" aria-pressed={status === value} onClick={() => setStatus(value)}><i className={`dot ${statusTone(value)}`}/>{value}</button>)}</div>
  </>;
  return <div className="shell">
    <header className="top"><div className="brand-block"><span className="logo"><Icon name="archive" size={22}/></span><div><strong className="brand">Qural-Zhabdyq Center</strong><small>Университет қоры</small></div></div>
      <div className="account-block"><span className="avatar" aria-hidden="true">{initials(user.name) || <Icon name="user" size={18}/>}</span><div className="account"><strong>{user.name}</strong><small>{admin ? 'Әкімші' : 'Оқытушы'}</small></div><button className="ghost logout" onClick={() => { void api('auth/logout',{method:'POST'}).catch(() => {}).finally(resetPrivate); }}><Icon name="logout" size={18}/><span>Шығу</span></button></div></header>
    <div className="body">
      <aside className="sidebar" aria-label="Негізгі мәзір"><p className="eyebrow-label">Инвентаризация</p><nav>{tabs.map(tab => <button key={tab.view} className="side-link" aria-current={tab.current ? 'page' : undefined} onClick={() => navigate(tab.view)}><Icon name={tab.icon}/><span>{tab.label}</span>{tab.view === 'admin' && <em>ADMIN</em>}</button>)}</nav><div className="tip"><strong>Жедел QR сканер</strong>Жабдықты бірден тексеру үшін камераны бағыттаңыз.</div></aside>
      <main className="content">{message && <p role="status" className="message"><Icon name="check" size={18}/><span>{message}</span></p>}
      {route.view === 'assets' && <section className="page"><div className="heading"><div><span className="eyebrow">Жалпы: {assets.length} жабдық тіркелген</span><h1>Жабдықтар каталогы және жылдам инспекция</h1></div><div className="head-actions">{admin && <button className="secondary desktop-only" onClick={() => openEditor('new')}><Icon name="plus" size={18}/>Жабдық қосу</button>}<button className="primary desktop-only" onClick={() => navigate('scanner')}><Icon name="scan" size={18}/>Жылдам QR сканер</button></div></div>
        <div className="kpis"><Kpi label="Белсенді қорда" value={working} hint={`/ ${percent(working)}%`} tone="ok" icon="check" percent={percent(working)}/><Kpi label="Жөндеуде / сервисте" value={repair} hint="бірлік" tone="warn" icon="wrench" percent={percent(repair)}/><Kpi label="Тексерілмеген" value={unchecked} hint="жабдық" tone="bad" icon="clock" percent={percent(unchecked)}/><Kpi label="Есептен шығарылған" value={retired} hint="актімен" tone="off" icon="ban" percent={percent(retired)}/></div>
        <div className="panel toolbar"><div className="filters"><label className="search"><span className="sr">Іздеу</span><Icon name="search"/><input value={search} onChange={event => setSearch(event.target.value)} type="search" placeholder="Түгендеу №, атауы немесе кодты іздеу…" aria-label="Жабдықты іздеу"/></label><button className="secondary mobile-only" ref={opener} onClick={() => setDrawer(true)}><Icon name="filter" size={18}/>Сүзгілер{activeFilters > 0 && <span className="count">{activeFilters}</span>}</button></div><div className="desktop-only">{chipFilters}</div></div>
        <p className="muted result-line">{visible.length} / {assets.length} жабдық</p>
        <div className="cards">{visible.map(item => <button className="asset-card" key={item.id} onClick={() => navigate('passport',item.id)}><span className="card-icon"><Icon name="monitor" size={22}/></span><span className="card-body"><span className="card-top"><span className="mono">{item.id}</span><Chip value={item.status}/></span><strong>{item.name}</strong><span className="meta"><span>№ {item.room} кабинет{item.building ? ` · ${item.building}` : ''}</span><span><Icon name="clock" size={14}/> Тексерілді: {date(lastChecks.get(item.id))}</span></span></span><span className="card-go"><Icon name="chevron"/></span></button>)}</div>
        {!visible.length && <div className="empty panel"><Icon name="search" size={28}/><p>Жабдық табылмады.</p></div>}
      </section>}
      {route.view === 'scanner' && <Scanner origins={origins} open={id => navigate('passport',id)}/>}
      {route.view === 'journal' && <section className="page"><div className="heading"><div><span className="eyebrow">Барлығы: {checks.length} жазба</span><h1>Тексеру журналы</h1></div></div><div className="cards journal">{checks.map(item => <article className="panel check-card" key={item.id}><div className="check-top"><span className="date"><Icon name="journal" size={16}/>{date(item.checkedAt)}</span><Chip value={item.result}/></div><strong>{nameOf(item.assetId) || item.assetId}</strong><span className="mono">#{item.assetId}</span><div className="inspector"><span className="avatar sm">{initials(item.inspector)}</span><span>Тексерген: <b>{item.inspector}</b></span></div>{item.note && <p className="note">«{item.note}»</p>}<button className="link" onClick={() => navigate('passport',item.assetId)}>Паспортты көру <Icon name="chevron" size={16}/></button></article>)}</div>{!checks.length && <div className="empty panel"><Icon name="journal" size={28}/><p>Тексерулер жоқ.</p></div>}</section>}
      {route.view === 'passport' && <section className="page passport"><button className="ghost back" onClick={() => navigate('assets')}><Icon name="back" size={18}/>Жабдықтарға қайту</button>{passport?.asset.id === route.id ? <><div className="panel passport-head"><div><div className="head-line"><span className="mono">#{passport.asset.id}</span><span className="chip off">Электронды паспорт</span></div><h1>{passport.asset.name}</h1><p className="muted">№ {passport.asset.room} кабинет{passport.asset.building ? ` · ${passport.asset.building}` : ''}</p></div><div className="head-side"><Chip value={passport.asset.status}/>{admin && <button className="secondary" onClick={() => openEditor(passport.asset)}><Icon name="edit" size={18}/>Өңдеу</button>}</div></div>
        <div className="detail-grid"><div className="stack">{equipment(passport.asset).some(part => part.model || part.serial) && <section className="panel"><h2>Жабдық құрамы және сериялық нөмірлер</h2><ul className="parts">{equipment(passport.asset).filter(part => part.model || part.serial).map(part => <li key={part.name}><span className="part-icon"><Icon name={part.icon}/></span><div><strong>{part.name}</strong><span>{part.model || '—'}</span></div><code>{part.serial ? `S/N: ${part.serial}` : '—'}</code></li>)}</ul></section>}
          <section className="panel"><h2>Тіркеу мәліметтері</h2><dl>{(['id','room','building','inventoryNo','status','notes'] as (keyof Asset)[]).map(key => <div key={key}><dt>{labels[key]}</dt><dd className={key === 'id' || key === 'inventoryNo' ? 'mono' : undefined}>{passport.asset[key] || '—'}</dd></div>)}</dl></section></div>
          <div className="stack"><section className="panel qr-card"><img className="qr" src={`/api/assets/${encodeURIComponent(passport.asset.id)}/qr.png`} alt="Паспорттың QR-коды" /><div><strong>QR жапсырмасы</strong><p className="muted">Корпустағы физикалық стикер</p><span className="mono">{passport.asset.id}</span></div></section>
            <section className="panel check-form"><h2>Тексеруді тіркеу</h2><label>Нәтиже<select value={result} onChange={event => {setResult(event.target.value); submission.current=crypto.randomUUID();}}>{results.map(value => <option key={value}>{value}</option>)}</select></label><label>Ескерту<textarea value={note} onChange={event => {setNote(event.target.value); submission.current=crypto.randomUUID();}} maxLength={500} placeholder="Жабдық күйі туралы қысқаша жазба…"/></label><button className="primary wide" onClick={() => setConfirmCheck(true)}><Icon name="check" size={18}/>Тексеруді қарау</button></section>
            <section className="panel"><h2>Тексеру тарихы</h2>{passport.checks.length ? <ol className="timeline">{passport.checks.map(item => <li key={item.id}><div className="tl-top"><strong>{item.result}</strong><span className="muted">{date(item.checkedAt)}</span></div><span className="muted">Тексерген: {item.inspector}</span>{item.note && <p>{item.note}</p>}</li>)}</ol> : <p className="muted">Бұл жабдық әлі тексерілмеген.</p>}</section></div></div>
        </> : <p className="muted">Паспорт жүктелуде…</p>}</section>}
      {route.view === 'admin' && admin && <section className="page"><div className="heading"><div><span className="eyebrow dark">Әкімшілік режим</span><h1>Жабдықтарды басқару және деректер аудиті</h1><p className="muted">Университеттің материалдық базасын бақылау, жабдықтарды қосу және есепті CSV файлға жүктеу панелі.</p></div></div>
        <div className="kpis"><Kpi label="Жалпы қор" value={assets.length} hint="бірлік" tone="info" icon="archive"/><Kpi label="Белсенді" value={working} hint={`/ ${percent(working)}%`} tone="ok" icon="check" percent={percent(working)}/><Kpi label="Назар аударуды қажет етеді" value={repair + unchecked} hint="бірлік" tone="bad" icon="warning"/><Kpi label="Журнал жазбалары" value={checks.length} hint="тексеру" tone="info" icon="journal"/></div>
        <section className="panel"><div className="admin-bar"><h2>Жабдықтар тізімі</h2><div className="head-actions"><button className="secondary" onClick={() => void downloadCsv().catch(error => setMessage(error.message))}><Icon name="download" size={18}/>CSV жүктеу (Экспорт)</button><button className="primary" onClick={() => openEditor('new')}><Icon name="plus" size={18}/>Жаңа жабдық қосу</button></div></div>
          <div className="table-wrap"><table><thead><tr><th>Инвентарьлық код</th><th>Атауы</th><th>Кабинет</th><th>Соңғы тексеру</th><th>Мәртебе</th><th><span className="sr">Әрекет</span></th></tr></thead><tbody>{assets.map(item => <tr key={item.id}><td className="mono">#{item.id}</td><td><strong>{item.name}</strong></td><td>№ {item.room}{item.building ? <small>{item.building}</small> : null}</td><td>{date(lastChecks.get(item.id))}</td><td><Chip value={item.status}/></td><td><button className="ghost" onClick={() => navigate('passport',item.id)}>Паспорт <Icon name="chevron" size={16}/></button></td></tr>)}</tbody></table></div>
          {!assets.length && <p className="muted pad">Жабдық тіркелмеген.</p>}</section></section>}
      </main></div>
    <nav className="bottom-nav" aria-label="Негізгі навигация"><button aria-current={route.view === 'assets' || route.view === 'passport' ? 'page':undefined} onClick={() => navigate('assets')}><Icon name="archive" size={24}/><span>Жабдықтар</span></button><button className="fab" aria-current={route.view === 'scanner' ? 'page':undefined} onClick={() => navigate('scanner')}><span className="fab-icon"><Icon name="scan" size={28}/></span><span>Сканерлеу</span></button><button aria-current={route.view === 'journal' ? 'page':undefined} onClick={() => navigate('journal')}><Icon name="journal" size={24}/><span>Тексеру журналы</span></button>{admin && <button className="admin-nav" aria-current={route.view === 'admin' ? 'page':undefined} onClick={() => navigate('admin')}><Icon name="shield" size={24}/><span>Басқару</span></button>}</nav>
    {drawer && <div className="drawer-backdrop" onMouseDown={event => {if (event.target === event.currentTarget) closeDrawer();}}><section className="drawer" role="dialog" aria-modal="true" aria-label="Сүзгілер"><div className="drawer-handle" onTouchStart={event => {drawerStart.current=event.touches[0].clientY;}} onTouchEnd={event => {if (drawerStart.current !== null && event.changedTouches[0].clientY - drawerStart.current > 65) closeDrawer(); drawerStart.current=null;}}><span/></div><div className="heading sheet-head"><h2><Icon name="filter" size={22}/>Сүзгілер</h2><button className="ghost icon" onClick={closeDrawer} aria-label="Жабу"><Icon name="close"/></button></div>{chipFilters}<div className="actions two"><button className="secondary" onClick={() => { setRoom(''); setStatus(''); }}>Тазарту</button><button className="primary" onClick={closeDrawer}>Қолдану</button></div></section></div>}
    {confirmCheck && passport && <div className="modal-backdrop"><section className="modal sheet" role="dialog" aria-modal="true" aria-label="Тексеруді растау"><div className="drawer-handle"><span/></div><div className="heading sheet-head"><div className="sheet-title"><span className="part-icon"><Icon name="shield"/></span><div><h2>Тексеруді растау хаттамасы</h2><p className="muted">Электрондық инвентаризация қорытындысы</p></div></div></div>
      <dl className="summary"><div><dt>Нысан коды</dt><dd className="mono">#{passport.asset.id}</dd></div><div><dt>Атауы</dt><dd>{passport.asset.name}</dd></div><div><dt>Орналасуы</dt><dd>№ {passport.asset.room} кабинет</dd></div><div><dt>Тіркелетін нәтиже</dt><dd><Chip value={result}/></dd></div></dl><p className="quote"><span className="muted">Қорытынды жазбасы:</span> {note ? `«${note}»` : '—'}</p>
      {checkError && <p role="alert" className="error"><Icon name="warning" size={18}/><span>{checkError}</span></p>}<div className="actions two"><button className="secondary" onClick={() => setConfirmCheck(false)} disabled={sending}>Өңдеуге қайта оралу</button><button className="primary" onClick={() => void sendCheck()} disabled={sending}>{sending ? 'Жіберілуде…':'Растау және сақтау'}</button></div></section></div>}
    {editing && admin && <div className="modal-backdrop"><section className="modal sheet edit-modal" role="dialog" aria-modal="true" aria-label="Жабдықты басқару"><div className="drawer-handle"><span/></div><div className="heading sheet-head"><h2>{editing === 'new' ? 'Жабдық қосу':'Жабдықты өңдеу'}</h2><button className="ghost icon" onClick={() => setEditing(null)} aria-label="Жабу"><Icon name="close"/></button></div><form onSubmit={saveAsset}><div className="form-grid">{assetFields.map(key => <label key={key}>{labels[key]}{key === 'status' ? <select value={assetDraft[key] || statuses[0]} onChange={event => setAssetDraft({...assetDraft,[key]:event.target.value})}>{statuses.map(value => <option key={value}>{value}</option>)}</select> : <input value={assetDraft[key] || ''} onChange={event => setAssetDraft({...assetDraft,[key]:event.target.value})} disabled={key === 'id' && editing !== 'new'} required={['id','name','room'].includes(key)}/>}</label>)}</div><div className="actions"><button className="primary">Сақтау</button>{editing !== 'new' && <button type="button" className="danger" onClick={() => void deleteAsset()}>Өшіру</button>}</div></form></section></div>}
  </div>;
}
