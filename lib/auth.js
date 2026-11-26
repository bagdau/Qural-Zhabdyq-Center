'use strict';

const { isIP } = require('node:net');

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

function publicOrigin(value) {
  const url = new URL(value);
  const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.pathname !== '/' ||
      url.search || url.hash || isIP(host) || !host.includes('.') || /\.(localhost|local|internal|lan)$/i.test(host)) {
    throw new Error('PUBLIC_APP_ORIGIN must be an HTTPS domain origin.');
  }
  return url.origin;
}

function cookieValue(req, name) {
  const entry = (req.headers.cookie || '').split(';').map(value => value.trim())
    .find(value => value.startsWith(name + '='));
  const value = entry?.slice(name.length + 1);
  return value && /^[A-Za-z0-9._~-]{1,3500}$/.test(value) ? value : '';
}

function makeAuth(env = process.env, secure = Boolean(env.VERCEL) || env.NODE_ENV === 'production') {
  const accessName = secure ? '__Host-campusasset-access' : 'campusasset-access';
  const refreshName = secure ? '__Secure-campusasset-refresh' : 'campusasset-refresh';

  async function call(endpoint, { access, body, method = body ? 'POST' : 'GET' } = {}) {
    const base = new URL(env.SUPABASE_URL);
    const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(base.hostname);
    if ((!isLocal || secure) && base.protocol !== 'https:') throw new Error('SUPABASE_URL requires HTTPS.');
    if (!env.SUPABASE_PUBLISHABLE_KEY) throw new Error('SUPABASE_PUBLISHABLE_KEY is required.');
    const headers = { apikey: env.SUPABASE_PUBLISHABLE_KEY };
    if (access) headers.Authorization = 'Bearer ' + access;
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch(new URL('/auth/v1/' + endpoint, base), {
      method, headers, body: body && JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(8000)
    }).catch(() => { throw httpError(503, 'Кіру қызметі уақытша қолжетімсіз.'); });
    if (response.status === 429) throw httpError(429, 'Сұрау тым көп. Біраз уақыттан кейін қайталап көріңіз.');
    if (!response.ok && response.status >= 500) throw httpError(503, 'Кіру қызметі уақытша қолжетімсіз.');
    return response;
  }

  function identity(user) {
    const role = user?.app_metadata?.campusasset_role;
    if (!user?.id || !user.email || !['admin', 'teacher'].includes(role)) {
      throw httpError(403, 'Бұл тіркелгіге CampusAsset жүйесіне кіру рұқсаты берілмеген.');
    }
    const displayName = user.app_metadata.campusasset_name;
    return { id: user.id, email: user.email, role, name: typeof displayName === 'string' && displayName.trim()
      ? displayName.trim().slice(0, 100) : user.email.slice(0, 100) };
  }

  function writeCookies(res, session) {
    const cookie = (name, value, path, maxAge) => {
      if (!/^[A-Za-z0-9._~-]{0,3500}$/.test(value)) throw new Error('Invalid session token.');
      return name + '=' + value + '; Path=' + path + '; Max-Age=' + maxAge +
        '; HttpOnly; SameSite=Lax' + (secure ? '; Secure' : '');
    };
    const expires = Number(session?.expires_in);
    const seconds = Number.isFinite(expires) ? Math.max(1, Math.min(3600, Math.floor(expires))) : 3600;
    res.setHeader('Set-Cookie', [
      cookie(accessName, session?.access_token || '', '/', session ? seconds : 0),
      cookie(refreshName, session?.refresh_token || '', '/api/auth', session ? 60 * 60 * 24 * 7 : 0)
    ]);
  }

  async function signIn(res, credentials) {
    const email = typeof credentials?.email === 'string' ? credentials.email.trim() : '';
    const password = credentials?.password;
    if (!email || email.length > 254 || typeof password !== 'string' || !password || password.length > 1024) {
      throw httpError(400, 'Электрондық поштаны және құпиясөзді енгізіңіз.');
    }
    const response = await call('token?grant_type=password', { body: { email, password } });
    if (!response.ok) throw httpError(401, 'Электрондық пошта немесе құпиясөз дұрыс емес.');
    const session = await response.json();
    const user = identity(session.user);
    writeCookies(res, session);
    return user;
  }

  async function refresh(req, res) {
    const token = cookieValue(req, refreshName);
    if (!token) throw httpError(401, 'Жүйеге кіріңіз.');
    const response = await call('token?grant_type=refresh_token', { body: { refresh_token: token } });
    if (!response.ok) {
      writeCookies(res);
      throw httpError(401, 'Сессия аяқталды. Қайта кіріңіз.');
    }
    const session = await response.json();
    try {
      const user = identity(session.user);
      writeCookies(res, session);
      return user;
    } catch (error) {
      writeCookies(res);
      throw error;
    }
  }

  async function authenticate(req) {
    const access = cookieValue(req, accessName);
    if (!access) throw httpError(401, 'Жүйеге кіріңіз.');
    const response = await call('user', { access });
    if (!response.ok) throw httpError(401, 'Сессия аяқталды. Қайта кіріңіз.');
    try { return identity(await response.json()); }
    catch (error) {
      if (error.status === 403) throw httpError(401, error.message);
      throw error;
    }
  }

  async function signOut(req, res) {
    writeCookies(res);
    let access = cookieValue(req, accessName);
    if (!access) {
      const token = cookieValue(req, refreshName);
      if (token) {
        const response = await call('token?grant_type=refresh_token', { body: { refresh_token: token } });
        if (response.ok) access = (await response.json()).access_token;
      }
    }
    if (access) await call('logout?scope=local', { access, method: 'POST' });
  }

  return { signIn, refresh, authenticate, signOut };
}

module.exports = { makeAuth, publicOrigin, httpError };
