import type { IncomingMessage, ServerResponse } from 'node:http';
import type pg from 'pg';
import { authenticate, finishPasswordRecovery, publicOrigin, refresh, requestPasswordRecovery, signIn, signOut, verifyPasswordRecovery } from './auth.js';
import { createAccount, deleteAccount, inviteAccount, listAccounts, updateAccount } from './auth-admin.js';
import { makeStore } from './store.js';
import { HttpError, record, User } from './types.js';
import type { LocationKind } from './types.js';
import { ID_REGEX } from './validation.js';
import { makeXlsx } from './export-xlsx.js';

const qrCode = require('qrcode') as { toString: (value: string, options: object) => Promise<string>; toBuffer: (value: string, options: object) => Promise<Buffer> };
const notFound = 'Компьютер табылмады.';
function json(res: ServerResponse, status: number, body: object): void { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' }).end(JSON.stringify(body)); }
async function bodyJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const limit = 32768;
  if (Number(req.headers['content-length']) > limit) throw new HttpError(413, 'Дерек көлемі тым үлкен.');
  if (req.headers['content-type']?.split(';')[0]?.trim().toLowerCase() !== 'application/json') throw new HttpError(415, 'JSON пішімін қолданыңыз.');
  let size = 0; const chunks: Buffer[] = [];
  for await (const chunk of req) { const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk); size += buffer.length; if (size > limit) throw new HttpError(413,'Дерек көлемі тым үлкен.'); chunks.push(buffer); }
  try { return record(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
  catch (error) { if (error instanceof HttpError) throw error; throw new HttpError(400,'Жіберілген деректердің пішімі дұрыс емес.'); }
}
function requireAdmin(user: User): void { if (user.role !== 'admin') throw new HttpError(403,'Бұл әрекетке әкімші рұқсаты қажет.'); }
export function csvEscape(value: unknown): string { let text = String(value ?? ''); if (/^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text; return '"' + text.replaceAll('"','""') + '"'; }
function sendCsv(res: ServerResponse, assets: Record<string, unknown>[]): void {
  const columns = ['id','name','building','room','inventoryNo','cpu','systemSerial','monitor','monitorSerial','keyboard','keyboardSerial','mouse','mouseSerial','status','notes'];
  const content = '\ufeff' + [columns.join(','),...assets.map(asset => columns.map(key => csvEscape(asset[key])).join(','))].join('\r\n');
  res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="qural-zhabdyq-center.csv"' }).end(content);
}
function guardMutation(req: IncomingMessage): void {
  if (['GET','HEAD','OPTIONS'].includes(req.method || '')) return;
  if (req.headers['x-campusasset-request'] !== '1') throw new HttpError(403,'Сұрау рұқсат етілген қолданбадан жіберілуі керек.');
  const expected = process.env.LOCAL_WEB_ORIGIN || publicOrigin();
  const allowed = new Set([expected]);
  const local = new URL(expected);
  if (local.protocol === 'http:' && local.hostname === 'localhost') {
    allowed.add(`http://127.0.0.1${local.port ? ':' + local.port : ''}`);
  } else if (local.protocol === 'http:' && local.hostname === '127.0.0.1') {
    allowed.add(`http://localhost${local.port ? ':' + local.port : ''}`);
  }
  if ((req.headers.origin && !allowed.has(req.headers.origin)) ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) {
    throw new HttpError(403,'Сұрау көзі рұқсат етілмеген.');
  }
}
export function makeHandler(pool: pg.Pool) {
  const store = makeStore(pool);
  const auditAccount = async (actor: User, action: string, accountId: string, fields: string[] = [], extra: Record<string, unknown> = {}) => {
    try {
      await pool.query('insert into campusasset.audit_events (actor_id,actor_email,action,asset_id,details) values ($1,$2,$3,$4,$5::jsonb)',
        [actor.id,actor.email,action,null,JSON.stringify({ accountId, fields:fields.filter(field => ['email','name','role','password'].includes(field)), ...extra })]);
    } catch { console.warn('Qural-Zhabdyq account audit write failed after Auth update.'); }
  };
  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    res.setHeader('Cache-Control','private, no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');
    try {
      const pathname = new URL(req.url || '/', 'http://api.invalid').pathname;
      const method = req.method || '';
      guardMutation(req);
      if (method === 'GET' && pathname === '/api/health') { await store.ready(); return json(res,200,{ok:true,app:'Qural-Zhabdyq Center',storage:'postgresql'}); }
      if (method === 'POST' && pathname === '/api/auth/login') return json(res,200,{user:await signIn(res,await bodyJson(req))});
      if (method === 'POST' && pathname === '/api/auth/refresh') return json(res,200,{user:await refresh(req,res)});
      if (method === 'POST' && pathname === '/api/auth/logout') { await signOut(req,res); return json(res,200,{ok:true}); }
      if (method === 'POST' && pathname.startsWith('/api/auth/recovery/') && process.env.PASSWORD_RECOVERY_ENABLED === '0') throw new HttpError(503,'Пошта арқылы құпиясөзді қалпына келтіру әзірге қолжетімсіз. Әкімшіге хабарласыңыз.');
      if (method === 'POST' && pathname === '/api/auth/recovery/request') { await requestPasswordRecovery(await bodyJson(req)); return json(res,200,{ok:true}); }
      if (method === 'POST' && pathname === '/api/auth/recovery/verify') { await verifyPasswordRecovery(res,await bodyJson(req)); return json(res,200,{ok:true}); }
      if (method === 'POST' && pathname === '/api/auth/recovery/password') return json(res,200,{user:await finishPasswordRecovery(req,res,await bodyJson(req))});
      const user = await authenticate(req);
      if (method === 'GET' && pathname === '/api/auth/session') return json(res,200,{user});
      if (method === 'GET' && pathname === '/api/admin/users/backup') {
        requireAdmin(user);
        const users = await listAccounts();
        await pool.query('insert into campusasset.audit_events (actor_id,actor_email,action,asset_id) values ($1,$2,$3,$4)', [user.id,user.email,'account.export',null]);
        res.writeHead(200,{ 'Content-Type':'application/json; charset=utf-8', 'Content-Disposition':'attachment; filename="qural-zhabdyq-users.json"' }).end(JSON.stringify({ exportedAt:new Date().toISOString(), users }));
        return;
      }
      if (pathname === '/api/admin/users') {
        requireAdmin(user);
        if (method === 'GET') return json(res,200,{users:await listAccounts()});
        if (method === 'POST') { const account = await createAccount(await bodyJson(req)); await auditAccount(user,'account.create',account.id,['email','name','role','password']); return json(res,201,{user:account}); }
      }
      if (pathname === '/api/admin/users/invite' && method === 'POST') { requireAdmin(user); if (process.env.EMAIL_INVITES_ENABLED === '0') throw new HttpError(503,'Пошта арқылы шақыру әзірге қолжетімсіз. Пайдаланушыны бастапқы құпиясөзбен қосыңыз.'); const account = await inviteAccount(await bodyJson(req)); await auditAccount(user,'account.invite',account.id,['email','name','role']); return json(res,201,{user:account}); }
      const accountPath = /^\/api\/admin\/users\/([0-9a-f-]{36})$/i.exec(pathname);
      if (accountPath && method === 'DELETE') {
        requireAdmin(user);
        const removed = await deleteAccount(accountPath[1]!,user.id);
        await auditAccount(user,'account.delete',removed.id,[],{ email:removed.email, role:removed.role });
        return json(res,200,{ ok:true });
      }
      if (accountPath && method === 'PATCH') {
        requireAdmin(user);
        const change = await bodyJson(req);
        const account = await updateAccount(accountPath[1]!,change);
        await auditAccount(user,change.role === null ? 'account.revoke' : 'account.update',account.id,Object.keys(change));
        if ('password' in change) await auditAccount(user,'account.password_reset',account.id,['password']);
        return json(res,200,{user:account});
      }
      if (method === 'GET' && pathname === '/api/qr-origins') return json(res,200,{origins:[publicOrigin()]});
      if (pathname === '/api/plans') {
        if (method === 'GET') return json(res,200,{plans:await store.plans()});
        if (method === 'POST') { requireAdmin(user); const plan = await store.createPlan(await bodyJson(req)); if (!plan) throw new HttpError(404,notFound); return json(res,201,{plan}); }
      }
      const planPath = /^\/api\/plans\/([0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/i.exec(pathname);
      if (planPath) {
        requireAdmin(user);
        if (method === 'PATCH') { const plan = await store.updatePlan(planPath[1]!,await bodyJson(req)); if (!plan) throw new HttpError(404,'Тапсырма табылмады.'); return json(res,200,{plan}); }
        if (method === 'DELETE') { if (!await store.cancelPlan(planPath[1]!)) throw new HttpError(404,'Тапсырма табылмады.'); return json(res,200,{ok:true}); }
      }
      if (method === 'GET' && pathname === '/api/export.csv') { requireAdmin(user); return sendCsv(res,await store.exportFor(user)); }
      if (method === 'GET' && pathname === '/api/export.xlsx') {
        requireAdmin(user);
        const data = await makeXlsx(await store.exportFor(user));
        res.writeHead(200, {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': 'attachment; filename="qural-zhabdyq-center.xlsx"',
          'Content-Length': data.length
        }).end(data);
        return;
      }
      if (method === 'GET' && pathname === '/api/locations') return json(res,200,await store.locations());
      const locationPath = /^\/api\/locations\/(buildings|floors|rooms)(?:\/([0-9a-f-]{36}))?$/i.exec(pathname);
      if (locationPath) {
        requireAdmin(user);
        const kind = locationPath[1]!.toLowerCase() as LocationKind;
        const locationId = locationPath[2]?.toLowerCase();
        if (!locationId && method === 'POST') return json(res,201,{ location:await store.createLocation(kind,await bodyJson(req),user) });
        if (locationId && method === 'PATCH') { const location = await store.updateLocation(kind,locationId,await bodyJson(req),user); if (!location) throw new HttpError(404,'Объект табылмады.'); return json(res,200,{ location }); }
        if (locationId && method === 'DELETE') { if (!await store.deleteLocation(kind,locationId,user)) throw new HttpError(404,'Объект табылмады.'); return json(res,200,{ ok:true }); }
      }
      if (pathname === '/api/assets') {
        if (method === 'GET') return json(res,200,{assets:await store.list()});
        if (method === 'POST') { requireAdmin(user); return json(res,201,{asset:await store.create(await bodyJson(req),user)}); }
      }
      if (method === 'GET' && pathname === '/api/checks') return json(res,200,{checks:await store.checks()});
      const checkPath = /^\/api\/checks\/([A-Za-z0-9_-]{1,100})$/.exec(pathname);
      if (checkPath) {
        requireAdmin(user);
        const id = checkPath[1]!;
        if (method === 'PATCH') { const check = await store.updateCheck(id,await bodyJson(req),user); if (!check) throw new HttpError(404,'Тексеру жазбасы табылмады.'); return json(res,200,{check}); }
        if (method === 'DELETE') { if (!await store.deleteCheck(id,user)) throw new HttpError(404,'Тексеру жазбасы табылмады.'); return json(res,200,{ok:true}); }
      }
      const match = /^\/api\/assets\/([A-Za-z0-9-]+)(?:\/(check|qr\.(svg|png)))?$/.exec(pathname);
      if (!match) throw new HttpError(404,'Маршрут табылмады.');
      const id = match[1]!.toUpperCase(); const operation = match[2]; const format = match[3];
      if (!ID_REGEX.test(id)) throw new HttpError(400,'Компьютер ID-і дұрыс емес.');
      if (format && method === 'GET') {
        if (!await store.exists(id)) throw new HttpError(404,notFound);
        const target = publicOrigin() + '/computer/' + id;
        const image = format === 'svg' ? await qrCode.toString(target,{type:'svg',width:300,margin:2,errorCorrectionLevel:'M'}) : await qrCode.toBuffer(target,{width:480,margin:4,errorCorrectionLevel:'M'});
        res.writeHead(200,{ 'Content-Type':format === 'svg' ? 'image/svg+xml; charset=utf-8':'image/png', 'Content-Disposition':`inline; filename="${id}.${format}"` }).end(image);
        return;
      }
      if (operation === 'check' && method === 'POST') { if (user.role === 'employee') throw new HttpError(403,'Тексеруді тіркеуге рұқсат жоқ.'); const check = await store.addCheck(id,await bodyJson(req),user); if (!check) throw new HttpError(404,notFound); return json(res,201,{check}); }
      if (!operation && method === 'GET') { const passport = await store.passport(id); if (!passport) throw new HttpError(404,notFound); return json(res,200,passport); }
      if (!operation && method === 'PUT') { requireAdmin(user); const asset = await store.update(id,await bodyJson(req),user); if (!asset) throw new HttpError(404,notFound); return json(res,200,{asset}); }
      if (!operation && method === 'DELETE') { requireAdmin(user); if (!await store.remove(id,user)) throw new HttpError(404,notFound); return json(res,200,{ok:true}); }
      throw new HttpError(404,'Маршрут табылмады.');
    } catch (error) {
      if (!(error instanceof HttpError)) {
        const path = req.url?.split('?')[0] || '/';
        const route = /^\/api\/assets\/[A-Za-z0-9-]+\/check$/.test(path) ? '/api/assets/:id/check'
          : path === '/api/health' ? '/api/health' : '/api/other';
        const pgError = error as { code?: unknown; constraint?: unknown; table?: unknown };
        console.error('Qural-Zhabdyq API:', JSON.stringify({
          method:req.method, route, name:error instanceof Error ? error.name : 'Unknown',
          code:typeof pgError?.code === 'string' ? pgError.code : undefined,
          constraint:typeof pgError?.constraint === 'string' ? pgError.constraint : undefined,
          table:typeof pgError?.table === 'string' ? pgError.table : undefined
        }));
      }
      const status = error instanceof HttpError ? error.status : 500;
      json(res,status,{error:error instanceof HttpError ? error.message:'Сервер қатесі.'});
    }
  };
}
