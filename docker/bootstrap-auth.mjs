import { createHmac } from 'node:crypto';

const secret = process.env.LOCAL_AUTH_JWT_SECRET;
if (!secret || secret.length < 32) throw new Error('LOCAL_AUTH_JWT_SECRET must have at least 32 characters.');
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const now = Math.floor(Date.now() / 1000);
const body = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ aud: 'authenticated', role: 'service_role', iss: 'supabase', iat: now, exp: now + 300 })}`;
const token = body + '.' + createHmac('sha256', secret).update(body).digest('base64url');
const users = [
  { email: process.env.LOCAL_ADMIN_EMAIL, password: process.env.LOCAL_ADMIN_PASSWORD, role: 'admin', name: 'Сынақ әкімшісі' },
  { email: process.env.LOCAL_TEACHER_EMAIL, password: process.env.LOCAL_TEACHER_PASSWORD, role: 'specialist', name: 'Сынақ маманы' }
];
for (const user of users) {
  if (!user.email || !user.password) throw new Error(`Missing local ${user.role} test credentials.`);
  const response = await fetch('http://auth:9999/admin/users', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, apikey: 'local-development-only', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: user.email, password: user.password, email_confirm: true,
      app_metadata: { campusasset_role: user.role, campusasset_name: user.name } }),
    signal: AbortSignal.timeout(10000)
  });
  if (response.ok) console.log(`Created local ${user.role} test account.`);
  else if (response.status === 422) console.log(`Local ${user.role} test account already exists.`);
  else throw new Error(`Local Auth bootstrap failed for ${user.role}: HTTP ${response.status}`);
}
