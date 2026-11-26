'use strict';

const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { handleApi, csvEscape } = require('./lib/http');
const { publicOrigin } = require('./lib/auth');
const securityHeaders = require('./vercel.json').headers[0].headers;

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const files = {
  '/index.html': ['public/index.html', 'text/html; charset=utf-8'],
  '/styles.css': ['public/styles.css', 'text/css; charset=utf-8'],
  '/app.js': ['public/app.js', 'application/javascript; charset=utf-8'],
  '/vendor/html5-qrcode.min.js': ['node_modules/html5-qrcode/html5-qrcode.min.js', 'application/javascript; charset=utf-8']
};
const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://campusasset.invalid').pathname;
  if (pathname.startsWith('/api/')) return handleApi(req, res, pathname);

  const page = pathname === '/' || pathname === '/computer' || /^\/computer\/[A-Za-z0-9-]+$/.test(pathname);
  const file = Object.hasOwn(files, pathname) ? files[pathname] : page ? files['/index.html'] : null;
  for (const { key, value } of securityHeaders) res.setHeader(key, value);
  res.setHeader('Cache-Control', 'no-store');
  if (!file || !['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(404).end('Маршрут табылмады.');
    return;
  }
  try {
    const data = await fs.readFile(path.join(__dirname, file[0]));
    res.writeHead(200, { 'Content-Type': file[1] }).end(req.method === 'HEAD' ? undefined : data);
  } catch {
    res.writeHead(500).end('Бетті жүктеу мүмкін болмады.');
  }
});

if (require.main === module) {
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) throw new Error('Local server must bind to loopback.');
  for (const key of ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'PUBLIC_APP_ORIGIN']) {
    if (!process.env[key]) throw new Error(`${key} is required. See .env.example.`);
  }
  publicOrigin(process.env.PUBLIC_APP_ORIGIN);
  server.listen(port, host, () => console.log(`Qural-Zhabdyq Center: http://${host === '::1' ? '[::1]' : host}:${port}`));
}
module.exports = { server, csvEscape };
