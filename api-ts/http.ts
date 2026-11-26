import type { IncomingMessage, ServerResponse } from 'node:http';
import type pg from 'pg';
import { authenticate, publicOrigin, refresh, signIn, signOut } from './auth.js';
import { makeStore } from './store.js';
import { HttpError, record, User } from './types.js';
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
      const user = await authenticate(req);
      if (method === 'GET' && pathname === '/api/auth/session') return json(res,200,{user});
      if (method === 'GET' && pathname === '/api/qr-origins') return json(res,200,{origins:[publicOrigin()]});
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
      if (pathname === '/api/assets') {
        if (method === 'GET') return json(res,200,{assets:await store.list()});
        if (method === 'POST') { requireAdmin(user); return json(res,201,{asset:await store.create(await bodyJson(req),user)}); }
      }
      if (method === 'GET' && pathname === '/api/checks') return json(res,200,{checks:await store.checks()});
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
      if (operation === 'check' && method === 'POST') { const check = await store.addCheck(id,await bodyJson(req),user); if (!check) throw new HttpError(404,notFound); return json(res,201,{check}); }
      if (!operation && method === 'GET') { const passport = await store.passport(id); if (!passport) throw new HttpError(404,notFound); return json(res,200,passport); }
      if (!operation && method === 'PUT') { requireAdmin(user); const asset = await store.update(id,await bodyJson(req),user); if (!asset) throw new HttpError(404,notFound); return json(res,200,{asset}); }
      if (!operation && method === 'DELETE') { requireAdmin(user); if (!await store.remove(id,user)) throw new HttpError(404,notFound); return json(res,200,{ok:true}); }
      throw new HttpError(404,'Маршрут табылмады.');
    } catch (error) {
      if (!(error instanceof HttpError)) console.error('Qural-Zhabdyq API:', error instanceof Error ? error.name : 'Unknown');
      const status = error instanceof HttpError ? error.status : 500;
      json(res,status,{error:error instanceof HttpError ? error.message:'Сервер қатесі.'});
    }
  };
}
