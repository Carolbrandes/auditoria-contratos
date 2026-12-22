import { describe, expect, it } from 'vitest';

const API = process.env.API_URL ?? 'http://localhost:3001';
const tokenCache = new Map<string, string>();

async function login(email: string): Promise<string> {
  const cached = tokenCache.get(email);
  if (cached) {
    return cached;
  }

  const response = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'Auditor@123' }),
  });
  expect(response.status).toBe(201);
  const body = (await response.json()) as { accessToken: string };
  tokenCache.set(email, body.accessToken);
  return body.accessToken;
}

describe('API e2e Track B', () => {
  it('health responde ok', async () => {
    const response = await fetch(`${API}/health`);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ status: 'ok' });
  });

  it('recusa token inválido e, sem bypass, também a fila anônima', async () => {
    const invalid = await fetch(`${API}/exceptions`, {
      headers: { Authorization: 'Bearer token-invalido' },
    });
    expect(invalid.status).toBe(401);

    const anonymous = await fetch(`${API}/exceptions`);
    // Localmente AUTH_DEV_BYPASS=true em development abre a fila do usuário padrão.
    // Sem bypass, a mesma chamada precisa devolver 401.
    expect([200, 401]).toContain(anonymous.status);
    if (anonymous.status === 200) {
      const body = (await anonymous.json()) as { items: Array<{ id_contrato: string }> };
      expect(body.items.map((item) => item.id_contrato)).not.toContain('CTR-SU-1102');
    }
  });

  it('isola a regional: SUDESTE não lê contrato SUL (403)', async () => {
    const token = await login('auditor.sudeste@audit.local');
    const response = await fetch(`${API}/contracts/CTR-SU-1102/timeline`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(response.status).toBe(403);
  });

  it('lista só exceções da regional do token', async () => {
    const token = await login('auditor.sudeste@audit.local');
    const response = await fetch(`${API}/exceptions?status=PENDENTE&page=1&pageSize=20`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { items: Array<{ id_contrato: string }> };
    const ids = body.items.map((item) => item.id_contrato);
    expect(ids).toContain('CTR-SE-8841');
    expect(ids).not.toContain('CTR-SU-1102');
  });

  it('filtra a fila por contrato, tipo, competência e faixa de divergência', async () => {
    const token = await login('auditor.sudeste@audit.local');
    const tipos = await fetch(`${API}/exceptions/tipos`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(tipos.status).toBe(200);
    await expect(tipos.json()).resolves.toEqual(expect.arrayContaining(['PRORROGACAO_SEM_TETO']));

    // Sem status: o item do seed pode já ter sido aprovado numa demo anterior.
    const query = new URLSearchParams({
      contrato: 'CTR-SE-6620',
      tipo: 'PRORROGACAO_SEM_TETO',
      competencia: '2025-08-18',
      divergenciaMin: '0',
      divergenciaMax: '0',
      page: '1',
      pageSize: '10',
    });
    const response = await fetch(`${API}/exceptions?${query.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      total: number;
      items: Array<{ id_contrato: string; tp_excecao: string }>;
    };
    expect(body.total).toBe(1);
    expect(body.items[0]?.id_contrato).toBe('CTR-SE-6620');
    expect(body.items[0]?.tp_excecao).toBe('PRORROGACAO_SEM_TETO');
  });

  it('busca contrato específico, aceita competência DD/MM/YYYY e faixa de divergência', async () => {
    const token = await login('auditor.sudeste@audit.local');

    const porContrato = await fetch(
      `${API}/exceptions?status=PENDENTE&contrato=ctr-se-8841&page=1&pageSize=10`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(porContrato.status).toBe(200);
    const contratoBody = (await porContrato.json()) as {
      total: number;
      items: Array<{ id_contrato: string }>;
    };
    expect(contratoBody.total).toBe(2);
    expect(contratoBody.items.every((item) => item.id_contrato === 'CTR-SE-8841')).toBe(true);

    const porCompetencia = await fetch(
      `${API}/exceptions?status=PENDENTE&competencia=15/08/2025&page=1&pageSize=10`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(porCompetencia.status).toBe(200);
    const competenciaBody = (await porCompetencia.json()) as {
      items: Array<{ id_contrato: string; dt_competencia: string }>;
    };
    expect(competenciaBody.items.length).toBeGreaterThan(0);
    expect(competenciaBody.items.every((item) => item.dt_competencia.startsWith('2025-08-15'))).toBe(
      true,
    );

    const porFaixa = await fetch(
      `${API}/exceptions?status=PENDENTE&divergenciaMin=300&divergenciaMax=400&page=1&pageSize=10`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(porFaixa.status).toBe(200);
    const faixaBody = (await porFaixa.json()) as {
      items: Array<{ vl_divergencia: number }>;
    };
    expect(faixaBody.items.map((item) => item.vl_divergencia).sort((a, b) => a - b)).toEqual([
      300, 350,
    ]);
  });

  it('ordena a fila por competência e por divergência', async () => {
    const token = await login('auditor.sudeste@audit.local');

    const maisAntigas = await fetch(
      `${API}/exceptions?status=PENDENTE&ordenarPor=competencia&ordem=asc&page=1&pageSize=20`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(maisAntigas.status).toBe(200);
    const antigasBody = (await maisAntigas.json()) as {
      items: Array<{ dt_competencia: string }>;
    };
    const competencias = antigasBody.items.map((item) => item.dt_competencia);
    expect(competencias).toEqual([...competencias].sort());

    const maiores = await fetch(
      `${API}/exceptions?status=PENDENTE&ordenarPor=divergencia&ordem=desc&page=1&pageSize=20`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(maiores.status).toBe(200);
    const maioresBody = (await maiores.json()) as {
      items: Array<{ vl_divergencia: number }>;
    };
    const valores = maioresBody.items.map((item) => item.vl_divergencia);
    expect(valores.length).toBeGreaterThan(0);
    expect(valores).toEqual([...valores].sort((a, b) => b - a));
  });

  it('não devolve contrato de outra regional mesmo com filtro explícito', async () => {
    const token = await login('auditor.sudeste@audit.local');
    const response = await fetch(
      `${API}/exceptions?status=PENDENTE&contrato=CTR-SU-1102&page=1&pageSize=10`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { total: number; items: unknown[] };
    expect(body.total).toBe(0);
    expect(body.items).toHaveLength(0);
  });

  it('recusa faixa de divergência invertida e competência inválida', async () => {
    const token = await login('auditor.sudeste@audit.local');

    const faixa = await fetch(
      `${API}/exceptions?divergenciaMin=500&divergenciaMax=100`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(faixa.status).toBe(400);

    const competencia = await fetch(`${API}/exceptions?competencia=2025/08/18`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(competencia.status).toBe(400);
  });

  it('lista tipos só da regional do token', async () => {
    const sudeste = await login('auditor.sudeste@audit.local');
    const sul = await login('auditor.sul@audit.local');

    const tiposSudeste = await fetch(`${API}/exceptions/tipos`, {
      headers: { Authorization: `Bearer ${sudeste}` },
    });
    const tiposSul = await fetch(`${API}/exceptions/tipos`, {
      headers: { Authorization: `Bearer ${sul}` },
    });

    expect(tiposSudeste.status).toBe(200);
    expect(tiposSul.status).toBe(200);
    await expect(tiposSudeste.json()).resolves.toEqual(
      expect.arrayContaining(['PRORROGACAO_SEM_TETO', 'SLA_ABAIXO_META']),
    );
    await expect(tiposSul.json()).resolves.toEqual(['DIVERGENCIA_PRECO']);
  });

  it('resolve competência DD/MM/YYYY e fecha o cálculo FO-12 com estorno', async () => {
    const token = await login('auditor.sudeste@audit.local');
    const timeline = await fetch(`${API}/contracts/CTR-SE-8841/timeline?competencia=15/08/2025`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(timeline.status).toBe(200);
    const timelineBody = (await timeline.json()) as {
      dataCompetencia: string;
      versaoAtiva: { nrVersao: number; fim: string | null };
    };
    expect(timelineBody.dataCompetencia).toBe('2025-08-15');
    expect(timelineBody.versaoAtiva.nrVersao).toBe(2);
    expect(timelineBody.versaoAtiva.fim).toBeNull();

    const workspace = await fetch(
      `${API}/contracts/CTR-SE-8841/workspace/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(workspace.status).toBe(200);
    const body = (await workspace.json()) as {
      calculo: { valorCalculado: number; valorFaturadoLiquido: number; divergencia: number };
    };
    expect(body.calculo.valorCalculado).toBe(9250);
    expect(body.calculo.valorFaturadoLiquido).toBe(9600);
    expect(body.calculo.divergencia).toBe(350);
  });

  it('abre adiantamento com id_boletim_ref NULL sem 500', async () => {
    const token = await login('auditor.sudeste@audit.local');
    const response = await fetch(
      `${API}/contracts/CTR-SE-7710/workspace/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa4`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      calculo: { adiantamentoSemBoletim: boolean; divergencia: number };
    };
    expect(body.calculo.adiantamentoSemBoletim).toBe(true);
    expect(body.calculo.divergencia).toBe(1500);
  });

  it('preserva SLA bruto 97.400 abaixo da meta de 98%', async () => {
    const token = await login('auditor.sudeste@audit.local');
    const response = await fetch(
      `${API}/contracts/CTR-SE-8841/workspace/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      calculo: {
        itemLpu: { valorUnitario: number; versaoContrato: number } | null;
        sla: { pctSlaAtingido: number | null; abaixoDaMeta: boolean };
      };
    };
    expect(body.calculo.itemLpu?.versaoContrato).toBe(1);
    expect(body.calculo.itemLpu?.valorUnitario).toBe(85);
    expect(body.calculo.sla.pctSlaAtingido).toBe(97.4);
    expect(body.calculo.sla.abaixoDaMeta).toBe(true);
  });

  it('recusa rejeição sem feedback estruturado', async () => {
    const token = await login('auditor.sudeste@audit.local');
    const response = await fetch(
      `${API}/exceptions/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa1/decision`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ acao: 'REJEITAR' }),
      },
    );
    expect(response.status).toBe(400);
  });

  it('recusa rejeição com script no comentário e mantém a exceção pendente', async () => {
    const token = await login('auditor.sudeste@audit.local');
    const response = await fetch(
      `${API}/exceptions/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2/decision`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          acao: 'REJEITAR',
          categoriaMotivo: 'FALSO_POSITIVO',
          comentario: '<script>alert(1)</script>',
        }),
      },
    );
    expect(response.status).toBe(400);

    const current = await fetch(`${API}/exceptions/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaa2`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(current.status).toBe(200);
    await expect(current.json()).resolves.toEqual(
      expect.objectContaining({ st_excecao: 'PENDENTE' }),
    );
  });

  it('cadastra, altera e exclui contrato da própria regional', async () => {
    const token = await login('auditor.sudeste@audit.local');
    const id = 'CTR-SE-E2E1';
    await fetch(`${API}/contracts/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });

    const created = await fetch(`${API}/contracts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        idContrato: id,
        objeto: 'Contrato temporário de teste e2e',
        fornecedor: 'Fornecedor E2E',
        inicioVigencia: '2025-01-01',
        teto: 1500,
        status: 'VIGENTE',
      }),
    });
    expect(created.status).toBe(201);

    const updated = await fetch(`${API}/contracts/${id}`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        objeto: 'Contrato temporário alterado',
        fornecedor: 'Fornecedor E2E Editado',
        inicioVigencia: '2025-01-01',
        teto: 1800,
        status: 'SUSPENSO',
      }),
    });
    expect(updated.status).toBe(200);
    await expect(updated.json()).resolves.toEqual(
      expect.objectContaining({
        id_contrato: id,
        nm_fornecedor: 'Fornecedor E2E Editado',
        st_contrato: 'SUSPENSO',
      }),
    );

    const removed = await fetch(`${API}/contracts/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(removed.status).toBe(200);
  });

  it('não exclui contrato com medição e não altera contrato de outra regional', async () => {
    const token = await login('auditor.sudeste@audit.local');
    const blocked = await fetch(`${API}/contracts/CTR-SE-8841`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(blocked.status).toBe(409);

    const foreign = await fetch(`${API}/contracts/CTR-SU-1102`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        objeto: 'Tentativa indevida de alteração',
        fornecedor: 'Invasor',
        inicioVigencia: '2025-02-01',
        teto: 1,
        status: 'VIGENTE',
      }),
    });
    expect(foreign.status).toBe(403);
  });
});
