import pg from 'pg';
import dotenv from 'dotenv';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: resolve(root, '.env') });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL ausente.');
  process.exit(1);
}

const attempts = 30;

for (let attempt = 1; attempt <= attempts; attempt += 1) {
  const client = new pg.Client({
    connectionString,
    ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : false,
  });
  try {
    await client.connect();
    await client.query('SELECT 1');
    await client.end();
    process.exit(0);
  } catch {
    try {
      await client.end();
    } catch {
      /* ignore */
    }
    if (attempt === attempts) {
      console.error('Banco indisponível depois de 30 tentativas.');
      process.exit(1);
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 1000));
  }
}
