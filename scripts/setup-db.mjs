import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import dotenv from 'dotenv';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: resolve(root, '.env') });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL ausente. Copie .env.example para .env e preencha os valores.');
  process.exit(1);
}

const client = new pg.Client({
  connectionString,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : false,
});

async function runSqlFile(relativePath) {
  const sql = readFileSync(resolve(root, relativePath), 'utf8');
  await client.query(sql);
}

async function main() {
  await client.connect();
  await runSqlFile('db/schema.sql');
  await runSqlFile('db/seed.sql');
  await client.end();
  const { spawnSync } = await import('node:child_process');
  const ingest = spawnSync(process.execPath, [resolve(root, 'scripts/ingest-origin.mjs')], {
    stdio: 'inherit',
  });
  if (ingest.status !== 0) {
    process.exit(ingest.status ?? 1);
  }
  console.log('Banco contract_audit pronto (origem + consolidação).');
}

main().catch(async (error) => {
  console.error('Falha ao preparar o banco:', error.message);
  try {
    await client.end();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
