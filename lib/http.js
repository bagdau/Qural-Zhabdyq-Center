'use strict';

const qrcode = require('qrcode');
const { makeAuth, publicOrigin, httpError } = require('./auth');
const { createPool } = require('./database');
const { makePostgresStore } = require('./postgres-store');
const { ID_REGEX } = require('./validation');

const notFound = 'Компьютер табылмады.';
const localAuth = makeAuth();
let store;

function getStore() {
  return store ||= makePostgresStore(createPool());
}

function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
}

async function bodyJson(req) {
  const limit = 32768;
  if (Number(req.headers['content-length']) > limit) throw httpError(413, 'Дерек көлемі тым үлкен.');
  if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw httpError(415, 'JSON пішімін қолданыңыз.');
  }
  try {
    let data;
    if ('body' in req) {
      data = req.body;
      if (Buffer.byteLength(JSON.stringify(data) ?? '') > limit) throw httpError(413, 'Дерек көлемі тым үлкен.');
    } else {
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > limit) throw httpError(413, 'Дерек көлемі тым үлкен.');
        chunks.push(chunk);
      }
      data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error();
    return data;
  } catch (error) {
    if (error.status === 413) throw error;
    throw httpError(400, 'Жіберілген деректердің пішімі дұрыс емес.');
  }
}

function csvEscape(value) {
  let text = String(value ?? '');
  if (/^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

function csv(res, assets) {
  const columns = ['id', 'name', 'building', 'room', 'inventoryNo', 'cpu', 'systemSerial', 'monitor', 'monitorSerial',
    'keyboard', 'keyboardSerial', 'mouse', 'mouseSerial', 'status', 'notes'];
  const content = '\ufeff' + [columns.join(','), ...assets.map(asset => columns.map(key => csvEscape(asset[key])).join(','))].join('\r\n');
  res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="qural-zhabdyq-center.csv"' });
  res.end(content);
}

async function qr(res, id, format) {
  const origin = publicOrigin(process.env.PUBLIC_APP_ORIGIN);
  const target = origin + '/computer/' + id;
  const image = format === 'svg'
    ? await qrcode.toString(target, { type: 'svg', width: 300, margin: 2, errorCorrectionLevel: 'M' })
    : await qrcode.toBuffer(target, { width: 480, margin: 4, errorCorrectionLevel: 'M' });
  res.writeHead(200, { 'Content-Type': format === 'svg' ? 'image/svg+xml; charset=utf-8' : 'image/png',
    'Content-Disposition': `inline; filename="${id}.${format}"` });
  res.end(image);
}

function requireAdmin(user) {
  if (user.role !== 'admin') throw httpError(403, 'Бұл әрекетке әкімші рұқсаты қажет.');
}

async function route(req, res, pathname, auth) {
  const method = req.method;
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const origin = req.headers.origin;
    const expected = process.env.PUBLIC_APP_ORIGIN;
    const local = process.env.NODE_ENV !== 'production' && !process.env.VERCEL;
    const requestOrigin = local && req.headers.host ? `http://${req.headers.host}` : expected;
    if ((origin && origin !== requestOrigin) || (!origin && req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')) {
      throw httpError(403, 'Сұрау көзі рұқсат етілмеген.');
    }
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && req.headers['x-campusasset-request'] !== '1') {
    throw httpError(403, 'Сұрау рұқсат етілген қолданбадан жіберілуі керек.');
  }
  if (method === 'GET' && pathname === '/api/health') return json(res, 200, { ok: true, app: 'Qural-Zhabdyq Center', storage: 'postgresql' });
  if (method === 'POST' && pathname === '/api/auth/login') {
    return json(res, 200, { user: await auth.signIn(res, await bodyJson(req)) });
  }
  if (method === 'POST' && pathname === '/api/auth/refresh') {
    return json(res, 200, { user: await auth.refresh(req, res) });
  }
  if (method === 'POST' && pathname === '/api/auth/logout') {
    await auth.signOut(req, res);
    return json(res, 200, { ok: true });
  }
  const user = await auth.authenticate(req);
  if (method === 'GET' && pathname === '/api/auth/session') return json(res, 200, { user });
  if (method === 'GET' && pathname === '/api/qr-origins') {
    return json(res, 200, { origins: [publicOrigin(process.env.PUBLIC_APP_ORIGIN)] });
  }
  if (method === 'GET' && pathname === '/api/export.csv') {
    requireAdmin(user);
    return csv(res, await getStore().exportFor(user));
  }
  if (pathname === '/api/assets') {
    if (method === 'GET') return json(res, 200, { assets: await getStore().list() });
    if (method === 'POST') {
      requireAdmin(user);
      return json(res, 201, { asset: await getStore().create(await bodyJson(req), user) });
    }
  }
  if (method === 'GET' && pathname === '/api/checks') return json(res, 200, { checks: await getStore().checks() });

  const match = pathname.match(/^\/api\/assets\/([A-Za-z0-9-]+)(?:\/(check|qr\.(svg|png)))?$/);
  if (!match) throw httpError(404, 'Маршрут табылмады.');
  const [, rawId, operation, format] = match;
  const id = rawId.toUpperCase();
  if (!ID_REGEX.test(id)) throw httpError(400, 'Компьютер ID-і дұрыс емес.');
  if (format && method === 'GET') {
    if (!await getStore().exists(id)) throw httpError(404, notFound);
    return qr(res, id, format);
  }
  if (operation === 'check' && method === 'POST') {
    const check = await getStore().addCheck(id, await bodyJson(req), user);
    if (!check) throw httpError(404, notFound);
    return json(res, 201, { check });
  }
  if (!operation && method === 'GET') {
    const passport = await getStore().passport(id);
    if (!passport) throw httpError(404, notFound);
    return json(res, 200, passport);
  }
  if (!operation && method === 'PUT') {
    requireAdmin(user);
    const asset = await getStore().update(id, await bodyJson(req), user);
    if (!asset) throw httpError(404, notFound);
    return json(res, 200, { asset });
  }
  if (!operation && method === 'DELETE') {
    requireAdmin(user);
    if (!await getStore().remove(id, user)) throw httpError(404, notFound);
    return json(res, 200, { ok: true });
  }
  throw httpError(404, 'Маршрут табылмады.');
}

async function handleApi(req, res, pathname, auth = localAuth) {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  try {
    await route(req, res, pathname, auth);
  } catch (error) {
    // Do not log request bodies, tokens, passwords or database row values.
    if (!error.status) console.error('CampusAsset API:', error.code || error.name);
    json(res, error.status || 500, { error: error.status ? error.message : 'Сервер қатесі.' });
  }
}

module.exports = { handleApi, csvEscape };
