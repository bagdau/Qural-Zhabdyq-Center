import http from 'node:http';
import { createPool } from './database.js';
import { makeHandler } from './http.js';
import { publicOrigin } from './auth.js';

for (const key of ['DATABASE_URL','SUPABASE_URL','SUPABASE_PUBLISHABLE_KEY','PUBLIC_APP_ORIGIN']) if (!process.env[key]) throw new Error(`${key} is required.`);
publicOrigin();
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';
const pool = createPool();
const server = http.createServer(makeHandler(pool));
server.listen(port,host,()=>console.log(`Qural-Zhabdyq Center API listening on ${host}:${port}`));
async function stop(): Promise<void> { server.close(); await pool.end(); }
process.on('SIGTERM',()=>{void stop();});
process.on('SIGINT',()=>{void stop();});
