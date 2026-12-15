import mysql from 'mysql2/promise';
import { readFileSync } from 'node:fs';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required. Copy server/.env.example to server/.env and configure MySQL.');

const url = new URL(process.env.DATABASE_URL);
if (!['mysql:', 'mysql2:'].includes(url.protocol)) throw new Error('DATABASE_URL must use the mysql:// protocol.');

export const pool = mysql.createPool({
  host: url.hostname,
  port: Number(url.port || 3306),
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  database: decodeURIComponent(url.pathname.replace(/^\//, '')),
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
  maxIdle: 5,
  idleTimeout: 60_000,
  connectTimeout: 10_000,
  timezone: 'Z',
  dateStrings: true,
  decimalNumbers: true,
  ...(process.env.DB_SSL === 'true' ? { ssl: { rejectUnauthorized: true } } : {}),
  ...(process.env.DB_SERVER_PUBLIC_KEY ? { serverPublicKey: readFileSync(process.env.DB_SERVER_PUBLIC_KEY) } : {}),
});

export async function query(sql, values = []) {
  const [rows] = await pool.execute(sql, values);
  return rows;
}
