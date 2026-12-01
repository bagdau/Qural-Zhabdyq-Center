import { isIP } from 'node:net';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { HttpError, User } from './types.js';

type SupabaseUser = { id?: string; email?: string; app_metadata?: { campusasset_role?: unknown; campusasset_name?: unknown } };
type Session = { user: SupabaseUser; access_token: string; refresh_token: string; expires_in: number };
const secure = process.env.SECURE_COOKIES !== '0';
const accessName = secure ? '__Host-campusasset-access' : 'campusasset-access';
const refreshName = secure ? '__Secure-campusasset-refresh' : 'campusasset-refresh';
const recoveryName = secure ? '__Secure-campusasset-recovery' : 'campusasset-recovery';

export function publicOrigin(value = process.env.PUBLIC_APP_ORIGIN): string {
  if (!value) throw new Error('PUBLIC_APP_ORIGIN is required.');
  const url = new URL(value); const host = url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.pathname !== '/' || url.search || url.hash || isIP(host) || !host.includes('.') || /\.(localhost|local|internal|lan)$/i.test(host)) throw new Error('PUBLIC_APP_ORIGIN must be an HTTPS domain origin.');
  return url.origin;
}
function cookie(req: IncomingMessage, name: string): string {
  const value = (req.headers.cookie || '').split(';').map(part => part.trim()).find(part => part.startsWith(name + '='))?.slice(name.length + 1);
  return value && /^[A-Za-z0-9._~-]{1,3500}$/.test(value) ? value : '';
}
async function call(endpoint: string, options: { access?: string; body?: unknown; method?: string } = {}): Promise<Response> {
  const base = process.env.SUPABASE_URL; const key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!base || !key) throw new Error('Supabase Auth configuration is required.');
  const url = new URL(base);
  if (url.protocol !== 'https:' && !(['localhost', '127.0.0.1', 'auth'].includes(url.hostname) && process.env.ALLOW_LOCAL_AUTH_HTTP === '1')) throw new Error('SUPABASE_URL requires HTTPS.');
  const headers: Record<string, string> = { apikey: key };
  if (options.access) headers.Authorization = 'Bearer ' + options.access;
  if (options.body) headers['Content-Type'] = 'application/json';
  let response: Response;
  const basePath = process.env.SUPABASE_AUTH_BASE_PATH || '/auth/v1/';
  try { response = await fetch(new URL(basePath.replace(/\/?$/, '/') + endpoint, url), { method: options.method || (options.body ? 'POST' : 'GET'), headers, body: options.body ? JSON.stringify(options.body) : undefined, redirect: 'error', signal: AbortSignal.timeout(8000) }); }
  catch { throw new HttpError(503, 'Кіру қызметі уақытша қолжетімсіз.'); }
  if (response.status === 429) throw new HttpError(429, 'Сұрау тым көп. Біраз уақыттан кейін қайталап көріңіз.');
  if (response.status >= 500) throw new HttpError(503, 'Кіру қызметі уақытша қолжетімсіз.');
  return response;
}
function identity(user: SupabaseUser): User {
  const stored = user?.app_metadata?.campusasset_role;
  // Ескі «teacher» рөлі жойылды: бұрын жасалған тіркелгілер маман ретінде жұмыс істей береді.
  const role = stored === 'teacher' ? 'specialist' : stored;
  if (!user?.id || !user.email || (role !== 'admin' && role !== 'employee' && role !== 'specialist')) throw new HttpError(403, 'Бұл тіркелгіге жүйеге кіру рұқсаты берілмеген.');
  const name = user.app_metadata?.campusasset_name;
  return { id: user.id, email: user.email, role, name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 100) : user.email.slice(0, 100) };
}
function writeCookies(res: ServerResponse, session?: Session): void {
  const make = (name: string, value: string, path: string, age: number) => `${name}=${value}; Path=${path}; Max-Age=${age}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
  const seconds = Number.isFinite(session?.expires_in) ? Math.max(1, Math.min(3600, Math.floor(session!.expires_in))) : 3600;
  res.setHeader('Set-Cookie', [make(accessName, session?.access_token || '', '/', session ? seconds : 0), make(refreshName, session?.refresh_token || '', '/api/auth', session ? 604800 : 0)]);
}
export async function signIn(res: ServerResponse, body: Record<string, unknown>): Promise<User> {
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const password = body.password;
  if (!email || email.length > 254 || typeof password !== 'string' || !password || password.length > 1024) throw new HttpError(400, 'Электрондық поштаны және құпиясөзді енгізіңіз.');
  const response = await call('token?grant_type=password', { body: { email, password } });
  if (!response.ok) throw new HttpError(401, 'Электрондық пошта немесе құпиясөз дұрыс емес.');
  const session = await response.json() as Session;
  const user = identity(session.user); writeCookies(res, session); return user;
}
export async function refresh(req: IncomingMessage, res: ServerResponse): Promise<User> {
  const token = cookie(req, refreshName); if (!token) throw new HttpError(401, 'Жүйеге кіріңіз.');
  const response = await call('token?grant_type=refresh_token', { body: { refresh_token: token } });
  if (!response.ok) { writeCookies(res); throw new HttpError(401, 'Сессия аяқталды. Қайта кіріңіз.'); }
  const session = await response.json() as Session;
  try { const user = identity(session.user); writeCookies(res, session); return user; }
  catch (error) { writeCookies(res); throw error; }
}
export async function authenticate(req: IncomingMessage): Promise<User> {
  const access = cookie(req, accessName); if (!access) throw new HttpError(401, 'Жүйеге кіріңіз.');
  const response = await call('user', { access }); if (!response.ok) throw new HttpError(401, 'Сессия аяқталды. Қайта кіріңіз.');
  try { return identity(await response.json() as SupabaseUser); }
  catch (error) { if (error instanceof HttpError && error.status === 403) throw new HttpError(401, error.message); throw error; }
}
export async function signOut(req: IncomingMessage, res: ServerResponse): Promise<void> {
  writeCookies(res); let access = cookie(req, accessName);
  if (!access) { const token = cookie(req, refreshName); if (token) { const response = await call('token?grant_type=refresh_token', { body: { refresh_token: token } }); if (response.ok) access = (await response.json() as Session).access_token; } }
  if (access) await call('logout?scope=local', { access, method: 'POST' });
}

export async function requestPasswordRecovery(body: Record<string, unknown>): Promise<void> {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) throw new HttpError(400, 'Электрондық пошта дұрыс емес.');
  const response = await call('recover', { body: { email } });
  if (!response.ok && response.status !== 400 && response.status !== 404) throw new HttpError(503, 'Хат жіберу қызметі уақытша қолжетімсіз.');
}

export async function verifyPasswordRecovery(res: ServerResponse, body: Record<string, unknown>): Promise<void> {
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const token = typeof body.code === 'string' ? body.code.trim() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6,8}$/.test(token)) throw new HttpError(400, 'Пошта немесе код дұрыс емес.');
  const response = await call('verify', { body: { email, token, type: 'recovery' } });
  if (!response.ok) throw new HttpError(400, 'Код жарамсыз немесе мерзімі аяқталған.');
  const session = await response.json() as Session;
  if (!session.access_token || session.user?.email?.toLowerCase() !== email) throw new HttpError(400, 'Код жарамсыз немесе мерзімі аяқталған.');
  res.setHeader('Set-Cookie', `${recoveryName}=${session.access_token}; Path=/api/auth/recovery/password; Max-Age=600; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`);
}

export async function finishPasswordRecovery(req: IncomingMessage, res: ServerResponse, body: Record<string, unknown>): Promise<User> {
  const password = body.password;
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) throw new HttpError(400, 'Құпиясөз кемінде 8 таңбадан тұруы керек.');
  const access = cookie(req, recoveryName);
  if (!access) throw new HttpError(401, 'Қалпына келтіру кодын қайта енгізіңіз.');
  const response = await call('user', { method: 'PUT', access, body: { password } });
  if (!response.ok) throw new HttpError(401, 'Қалпына келтіру мерзімі аяқталды.');
  const data = await response.json() as SupabaseUser;
  const user = await signIn(res, { email: data.email, password });
  const active = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', [...(Array.isArray(active) ? active : active ? [String(active)] : []), `${recoveryName}=; Path=/api/auth/recovery/password; Max-Age=0; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`]);
  return user;
}
