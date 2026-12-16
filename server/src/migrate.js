import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { getDbConnectionConfig } from './db.js';
import { up as migrateWorkspace } from '../migrations/002_workspace.js';
import { up as migrateGoogleJwt } from '../migrations/003_google_jwt.js';

const connection = await mysql.createConnection(getDbConnectionConfig({ multipleStatements: true }));
try {
  await connection.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    name VARCHAR(190) PRIMARY KEY,
    applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`);
  const migrations = [
    { name: '001_auth.sql', async apply() { const file = fileURLToPath(new URL('../migrations/001_auth.sql', import.meta.url)); await connection.query(await readFile(path.resolve(file), 'utf8')); } },
    { name: '002_workspace', async apply() { await migrateWorkspace(connection); } },
    { name: '003_google_jwt', async apply() { await migrateGoogleJwt(connection); } },
  ];
  for (const migration of migrations) {
    const [done] = await connection.execute('SELECT name FROM schema_migrations WHERE name = ?', [migration.name]);
    if (done.length) { console.log(`Already applied ${migration.name}`); continue; }
    await migration.apply();
    await connection.execute('INSERT INTO schema_migrations (name) VALUES (?)', [migration.name]);
    console.log(`Applied ${migration.name}`);
  }
} finally {
  await connection.end();
}
