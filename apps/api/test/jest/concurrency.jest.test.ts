import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import dotenv from 'dotenv';
import pg from 'pg';

dotenv.config({ path: resolve(__dirname, '../../../../.env') });

const API = process.env.API_URL ?? 'http://localhost:3001';

async function login(): Promise<string> {
  const response = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'auditor.sudeste@audit.local',
      password: 'Auditor@123',
    }),
  });
  expect(response.status).toBe(201);
  const body = (await response.json()) as { accessToken: string };
  return body.accessToken;
}

describe('Concorrência de decisão', () => {
  it('três aprovações paralelas: só uma fecha a exceção', async () => {
    const exceptionId = randomUUID();
    const client = new pg.Client({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : false,
    });
    await client.connect();
    await client.query(
      `INSERT INTO tb_excecoes_auditoria
         (id_excecao, id_contrato, id_fatura, id_medicao, cd_regional, tp_excecao, ds_resumo,
          vl_calculado, vl_faturado_liquido, vl_divergencia, dt_competencia, st_excecao)
       VALUES ($1, 'CTR-SE-8841', 'FAT-SE-9001', 'MED-SE-1001', 'SUDESTE', 'DIVERGENCIA_PRECO',
               'Exceção temporária do teste de concorrência', 1, 1, 0, DATE '2025-08-15', 'PENDENTE')`,
      [exceptionId],
    );

    try {
      const token = await login();
      const payload = {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ acao: 'APROVAR' }),
      };
      const results = await Promise.all([
        fetch(`${API}/exceptions/${exceptionId}/decision`, payload),
        fetch(`${API}/exceptions/${exceptionId}/decision`, payload),
        fetch(`${API}/exceptions/${exceptionId}/decision`, payload),
      ]);
      const statuses = results.map((item) => item.status);
      expect(statuses.filter((status) => status === 201).length).toBe(1);
      expect(statuses.filter((status) => status === 400).length).toBe(2);
    } finally {
      await client.query('DELETE FROM tb_decisoes_humanas WHERE id_excecao = $1', [exceptionId]);
      await client.query('DELETE FROM tb_excecoes_auditoria WHERE id_excecao = $1', [exceptionId]);
      await client.end();
    }
  });
});
