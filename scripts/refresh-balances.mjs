import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import dotenv from 'dotenv';
import { toIso } from './lib/consolidate-origin.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: resolve(root, '.env') });

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL ausente.');
  process.exit(1);
}

function isoDate(value) {
  if (!value) {
    return null;
  }
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    return text.slice(0, 10);
  }
  return toIso(text);
}

const client = new pg.Client({
  connectionString,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : false,
});

async function main() {
  await client.connect();
  const contracts = await client.query(
    `SELECT DISTINCT cd_contrato FROM tb_contratos_consolidados`,
  );
  for (const contract of contracts.rows) {
    const versions = await client.query(
      `SELECT nr_versao, dt_inicio_vigencia::text, dt_fim_vigencia::text, vl_teto_contratual::text
         FROM tb_contratos_consolidados
        WHERE cd_contrato = $1
        ORDER BY nr_versao`,
      [contract.cd_contrato],
    );
    const invoices = await client.query(
      `SELECT tp_movimento, vl_total_movimento::text, dt_emissao_nf
         FROM tb_faturas_sap
        WHERE cd_contrato = $1`,
      [contract.cd_contrato],
    );
    const dates = new Set(invoices.rows.map((row) => isoDate(row.dt_emissao_nf)).filter(Boolean));
    if (dates.size === 0 && versions.rows[0]) {
      dates.add(isoDate(versions.rows[0].dt_inicio_vigencia));
    }
    for (const dataRef of dates) {
      const vigentes = versions.rows.filter((version) => {
        const inicio = isoDate(version.dt_inicio_vigencia);
        const fim = isoDate(version.dt_fim_vigencia);
        return inicio && dataRef >= inicio && (!fim || dataRef <= fim);
      });
      vigentes.sort((a, b) => b.nr_versao - a.nr_versao);
      const iniciadas = versions.rows.filter((version) => {
        const inicio = isoDate(version.dt_inicio_vigencia);
        return inicio && dataRef >= inicio;
      });
      iniciadas.sort((a, b) => b.nr_versao - a.nr_versao);
      const teto = vigentes[0]
        ? Number(vigentes[0].vl_teto_contratual)
        : iniciadas[0]
          ? Number(iniciadas[0].vl_teto_contratual)
          : 0;
      const consumido = invoices.rows.reduce((acc, invoice) => {
        const emissao = isoDate(invoice.dt_emissao_nf);
        if (!emissao || emissao > dataRef) {
          return acc;
        }
        const valor = Math.abs(Number(invoice.vl_total_movimento));
        return acc + (invoice.tp_movimento === 'ESTORNO' ? -valor : valor);
      }, 0);
      await client.query(
        `INSERT INTO tb_saldos_contrato (cd_contrato, dt_referencia, vl_teto, vl_consumido, vl_saldo)
         VALUES ($1, $2::date, $3, $4, $5)
         ON CONFLICT (cd_contrato, dt_referencia) DO UPDATE
           SET vl_teto = EXCLUDED.vl_teto,
               vl_consumido = EXCLUDED.vl_consumido,
               vl_saldo = EXCLUDED.vl_saldo,
               dt_calculo = NOW()`,
        [contract.cd_contrato, dataRef, teto, consumido, teto - consumido],
      );
    }
  }
  await client.end();
  console.log(`Saldos atualizados: ${contracts.rows.length} contratos.`);
}

main().catch(async (error) => {
  console.error('Falha ao atualizar saldos:', error.message);
  try {
    await client.end();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
