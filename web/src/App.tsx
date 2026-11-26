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
  const visible = assets.filter(item => (!room || item.room === room) && (!status || item.status === status) && (!search || item.id.toLowerCase().includes(search.toLowerCase())));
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
  if (loading) return <main className="center"><p>Жүктелуде…</p></main>;
  if (!user) return <main className="center"><form className="panel login" onSubmit={signIn}><strong className="brand">Qural-Zhabdyq Center</strong><h1>Жүйеге кіру</h1><p>Паспорттар мен журналды ашу үшін тіркелгіңізбен кіріңіз.</p><label>Электрондық пошта<input type="email" name="email" required autoComplete="username" /></label><label>Құпиясөз<input type="password" name="password" required autoComplete="current-password" /></label>{message && <p role="alert" className="error">{message}</p>}<button className="primary">Кіру</button></form></main>;
  return <div className="shell"><header className="top"><strong className="brand">Qural-Zhabdyq Center</strong><div><span className="account">{user.name}</span>{user.role === 'admin' && <button onClick={() => navigate('admin')}>Басқару</button>}<button onClick={() => { void api('auth/logout',{method:'POST'}).catch(() => {}).finally(resetPrivate); }}>Шығу</button></div></header>
    <main className="content">{message && <p role="status" className="message">{message}</p>}
      {route.view === 'assets' && <section className="page"><div className="heading"><h1>Жабдықтар</h1>{user.role === 'admin' && <button onClick={() => { setEditing('new'); setAssetDraft({status:statuses[0]}); }}>Жабдық қосу</button>}</div>
        <div className="filters"><label>Код бойынша іздеу<input value={search} onChange={event => setSearch(event.target.value)} type="search" placeholder="PC-405-012"/></label><button ref={opener} onClick={() => setDrawer(true)}>Сүзгілер</button></div>
        <p className="muted">{visible.length} / {assets.length} жабдық</p><div className="cards">{visible.map(item => <button className="asset-card" key={item.id} onClick={() => navigate('passport',item.id)}><strong>{item.name}</strong><span className="mono">{item.id}</span><span>Кабинет: {item.room}</span><span>Жағдайы: {item.status}</span><span>Соңғы тексеру: {date(lastChecks.get(item.id))}</span><span className="card-action">Паспортты ашу →</span></button>)}</div>
        {!visible.length && <p>Жабдық табылмады.</p>}
      </section>}
      {route.view === 'scanner' && <Scanner origins={origins} open={id => navigate('passport',id)}/>}
      {route.view === 'journal' && <section className="page"><h1>Тексеру журналы</h1><div className="cards">{checks.map(item => <article className="panel check-card" key={item.id}><button className="link" onClick={() => navigate('passport',item.assetId)}>{item.assetId}</button><strong>{item.result}</strong><span>{item.inspector}</span><span>{date(item.checkedAt)}</span>{item.note && <p>{item.note}</p>}</article>)}</div>{!checks.length && <p>Тексерулер жоқ.</p>}</section>}
      {route.view === 'passport' && <section className="page passport"><button onClick={() => navigate('assets')}>← Жабдықтарға қайту</button>{passport?.asset.id === route.id ? <><div className="heading"><div><h1>{passport.asset.name}</h1><p>{passport.asset.id} · {passport.asset.room}-кабинет · {passport.asset.status}</p></div>{user.role === 'admin' && <button onClick={() => {setEditing(passport.asset);setAssetDraft({...passport.asset});}}>Өңдеу</button>}</div>
        <div className="detail-grid"><section className="panel"><h2>Паспорт</h2><dl>{assetFields.filter(key => key !== 'name').map(key => <div key={key}><dt>{labels[key]}</dt><dd>{passport.asset[key] || '—'}</dd></div>)}</dl><h3>QR жапсырмасы</h3><img className="qr" src={`/api/assets/${encodeURIComponent(passport.asset.id)}/qr.png`} alt="Паспорттың QR-коды" /></section>
          <div><section className="panel check-form"><h2>Тексеруді тіркеу</h2><label>Нәтиже<select value={result} onChange={event => {setResult(event.target.value); submission.current=crypto.randomUUID();}}>{results.map(value => <option key={value}>{value}</option>)}</select></label><label>Ескерту<textarea value={note} onChange={event => {setNote(event.target.value); submission.current=crypto.randomUUID();}} maxLength={500}/></label><button className="primary" onClick={() => setConfirmCheck(true)}>Тексеруді қарау</button></section><section className="panel"><h2>Тексеру тарихы</h2>{passport.checks.map(item => <article className="history" key={item.id}><strong>{item.result}</strong><span>{date(item.checkedAt)} · {item.inspector}</span><p>{item.note}</p></article>)}</section></div></div>
        </> : <p>Паспорт жүктелуде…</p>}</section>}
      {route.view === 'admin' && user.role === 'admin' && <section className="page"><h1>Әкімші әрекеттері</h1><button onClick={() => void downloadCsv().catch(error => setMessage(error.message))}>CSV жүктеу</button><button onClick={() => {setEditing('new');setAssetDraft({status:statuses[0]});}}>Жабдық қосу</button></section>}
    </main>
    <nav className="bottom-nav" aria-label="Негізгі навигация"><button aria-current={route.view === 'assets' || route.view === 'passport' ? 'page':undefined} onClick={() => navigate('assets')}>Жабдықтар</button><button aria-current={route.view === 'scanner' ? 'page':undefined} onClick={() => navigate('scanner')}>Сканерлеу</button><button aria-current={route.view === 'journal' ? 'page':undefined} onClick={() => navigate('journal')}>Тексеру журналы</button>{user.role === 'admin' && <button className="admin-nav" onClick={() => navigate('admin')}>Басқару</button>}</nav>
    {drawer && <div className="drawer-backdrop" onMouseDown={event => {if (event.target === event.currentTarget) closeDrawer();}}><section className="drawer" aria-label="Сүзгілер"><div className="drawer-handle" onTouchStart={event => {drawerStart.current=event.touches[0].clientY;}} onTouchEnd={event => {if (drawerStart.current !== null && event.changedTouches[0].clientY - drawerStart.current > 65) closeDrawer(); drawerStart.current=null;}}><span/></div><div className="heading"><h2>Сүзгілер</h2><button onClick={closeDrawer}>Жабу</button></div><label>Кабинет<select value={room} onChange={event => setRoom(event.target.value)}><option value="">Барлық кабинеттер</option>{rooms.map(value => <option key={value}>{value}</option>)}</select></label><label>Жағдайы<select value={status} onChange={event => setStatus(event.target.value)}><option value="">Барлық жағдайлар</option>{statuses.map(value => <option key={value}>{value}</option>)}</select></label><button className="primary" onClick={closeDrawer}>Көрсету</button></section></div>}
    {confirmCheck && passport && <div className="modal-backdrop"><section className="panel modal" role="dialog" aria-modal="true" aria-label="Тексеруді растау"><h2>Тексеруді растау</h2><p><strong>{passport.asset.id}</strong> · {passport.asset.room}-кабинет</p><p>Нәтиже: {result}</p><p>Ескерту: {note || '—'}</p>{checkError && <p role="alert" className="error">{checkError}</p>}<div className="actions"><button onClick={() => setConfirmCheck(false)} disabled={sending}>Артқа</button><button className="primary" onClick={() => void sendCheck()} disabled={sending}>{sending ? 'Жіберілуде…':'Растау'}</button></div></section></div>}
    {editing && user.role === 'admin' && <div className="modal-backdrop"><section className="panel modal edit-modal" role="dialog" aria-modal="true" aria-label="Жабдықты басқару"><div className="heading"><h2>{editing === 'new' ? 'Жабдық қосу':'Жабдықты өңдеу'}</h2><button onClick={() => setEditing(null)}>Жабу</button></div><form onSubmit={saveAsset}><div className="form-grid">{assetFields.map(key => <label key={key}>{labels[key]}{key === 'status' ? <select value={assetDraft[key] || statuses[0]} onChange={event => setAssetDraft({...assetDraft,[key]:event.target.value})}>{statuses.map(value => <option key={value}>{value}</option>)}</select> : <input value={assetDraft[key] || ''} onChange={event => setAssetDraft({...assetDraft,[key]:event.target.value})} disabled={key === 'id' && editing !== 'new'} required={['id','name','room'].includes(key)}/>}</label>)}</div><div className="actions"><button className="primary">Сақтау</button>{editing !== 'new' && <button type="button" className="danger" onClick={() => void deleteAsset()}>Өшіру</button>}</div></form></section></div>}
  </div>;
}
