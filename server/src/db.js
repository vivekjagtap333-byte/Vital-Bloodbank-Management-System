import mysql from 'mysql2/promise';
import { readFileSync } from 'node:fs';

export function getDbConnectionConfig({ multipleStatements = false } = {}) {
  let host;
  let port;
  let user;
  let password;
  let database;

  if (process.env.DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL);
    if (!['mysql:', 'mysql2:'].includes(url.protocol)) {
      throw new Error('DATABASE_URL must use the mysql:// protocol.');
    }
    host = url.hostname;
    port = Number(url.port || 3306);
    user = decodeURIComponent(url.username);
    password = decodeURIComponent(url.password);
    database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  } else if (process.env.DB_HOST && process.env.DB_USER && process.env.DB_NAME) {
    host = process.env.DB_HOST;
    port = Number(process.env.DB_PORT || 3306);
    user = process.env.DB_USER;
    password = process.env.DB_PASSWORD || '';
    database = process.env.DB_NAME;
  } else {
    throw new Error('DATABASE_URL (or DB_HOST, DB_USER, DB_PASSWORD, DB_NAME) is required. Copy server/.env.example to server/.env and configure MySQL.');
  }

  return {
    host,
    port,
    user,
    password,
    database,
    timezone: 'Z',
    dateStrings: true,
    decimalNumbers: true,
    ...(multipleStatements ? { multipleStatements: true } : {}),
    ...(process.env.DB_SSL === 'true' ? { ssl: { rejectUnauthorized: true } } : {}),
    ...(process.env.DB_SERVER_PUBLIC_KEY ? { serverPublicKey: readFileSync(process.env.DB_SERVER_PUBLIC_KEY) } : {}),
  };
}

export const pool = mysql.createPool({
  ...getDbConnectionConfig(),
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT || 10),
  maxIdle: 5,
  idleTimeout: 60_000,
  connectTimeout: 10_000,
});

export async function query(sql, values = []) {
  const [rows] = await pool.execute(sql, values);
  return rows;
}
