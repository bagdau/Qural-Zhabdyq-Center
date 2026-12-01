const origin = process.env.LOCAL_WEB_ORIGIN || 'http://localhost:8080';
async function request(path, options = {}) {
  return fetch(origin + '/api/' + path, { ...options, headers: { Origin: origin, 'X-CampusAsset-Request': '1', ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers }, cache: 'no-store' });
}
for (const [email, password, role] of [
  [process.env.LOCAL_ADMIN_EMAIL || 'admin@local.test', process.env.LOCAL_ADMIN_PASSWORD || 'admin123', 'admin'],
  [process.env.LOCAL_TEACHER_EMAIL || 'teacher@local.test', process.env.LOCAL_TEACHER_PASSWORD || 'teacher123', 'specialist']
]) {
  const login = await request('auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  const payload = await login.json();
  if (login.status !== 200 || payload.user?.role !== role) throw new Error(`${role} login failed: HTTP ${login.status}`);
  const cookie = login.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
  const passport = await request('assets', { headers: { Cookie: cookie } });
  if (passport.status !== 200) throw new Error(`${role} list failed: HTTP ${passport.status}`);
  if (role === 'specialist') {
    const csv = await request('export.csv', { headers: { Cookie: cookie } });
    if (csv.status !== 403) throw new Error(`specialist CSV should be 403, got ${csv.status}`);
    const mutation = await request('assets', { method: 'POST', headers: { Cookie: cookie }, body: JSON.stringify({ id: 'TEST-PC-999', name: 'Тыйым салынған', room: '999' }) });
    if (mutation.status !== 403) throw new Error(`specialist asset create should be 403, got ${mutation.status}`);
  }
  console.log(`${role}: login 200, assets 200${role === 'specialist' ? ', CSV 403, asset create 403' : ''}`);
}
const guest = await request('assets');
if (guest.status !== 401) throw new Error(`guest assets should be 401, got ${guest.status}`);
console.log('guest: assets 401');
