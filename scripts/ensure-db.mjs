import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import dotenv from 'dotenv';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: resolve(root, '.env') });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL ausente.');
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

  // Seed só entra em banco vazio. Se o Render dormir e voltar, o Neon
  // já tem os contratos cadastrados, alterados ou excluídos.
  const existing = await client.query('SELECT COUNT(*)::int AS total FROM tb_contratos_mestre');
  if (existing.rows[0].total === 0) {
    await runSqlFile('db/seed.sql');
    console.log('Banco vazio: schema + seed inicial aplicados.');
  } else {
    console.log('Banco já possui contratos: seed ignorado para preservar as alterações.');
  }

  const consolidated = await client.query(
    'SELECT COUNT(*)::int AS total FROM tb_contratos_consolidados WHERE fl_origem = TRUE',
  );
  await client.end();

  if (consolidated.rows[0].total === 0) {
    const { spawnSync } = await import('node:child_process');
    const ingest = spawnSync(process.execPath, [resolve(root, 'scripts/ingest-origin.mjs')], {
      stdio: 'inherit',
    });
    if (ingest.status !== 0) {
      process.exit(ingest.status ?? 1);
    }
  } else {
    console.log('Camada consolidada já existe: ingestão ignorada.');
  }

  const { spawnSync } = await import('node:child_process');
  const balances = spawnSync(process.execPath, [resolve(root, 'scripts/refresh-balances.mjs')], {
    stdio: 'inherit',
  });
  if (balances.status !== 0) {
    process.exit(balances.status ?? 1);
  }
}

main().catch(async (error) => {
  console.error('Falha ao garantir o banco:', error.message);
  try {
    await client.end();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
