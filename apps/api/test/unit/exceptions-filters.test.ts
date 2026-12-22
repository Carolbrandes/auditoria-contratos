import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ExceptionsService } from '../../src/exceptions/exceptions.service';
import { AuthenticatedUser } from '../../src/common/types';

const auditorSudeste: AuthenticatedUser = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'auditor.sudeste@audit.local',
  name: 'Ana Auditora',
  role: 'AUDITOR',
  regional: 'SUDESTE',
};

function createService() {
  const db = {
    query: vi.fn(),
  };
  const service = new ExceptionsService(db as never, {} as never);
  return { db, service };
}

describe('ExceptionsService filtros da fila', () => {
  it('restringe a query à regional do usuário e aplica contrato em maiúsculas', async () => {
    const { db, service } = createService();
    db.query
      .mockResolvedValueOnce({ rows: [{ total: '1' }] })
      .mockResolvedValueOnce({
        rows: [{ id_contrato: 'CTR-SE-6620', tp_excecao: 'PRORROGACAO_SEM_TETO' }],
      });

    const result = await service.list(auditorSudeste, {
      contrato: ' ctr-se-6620 ',
      tipo: 'PRORROGACAO_SEM_TETO',
      status: 'PENDENTE',
      page: 1,
      pageSize: 10,
    });

    expect(result.total).toBe(1);
    expect(db.query).toHaveBeenCalledTimes(2);

    const [countSql, countParams] = db.query.mock.calls[0] as [string, unknown[]];
    expect(countSql).toContain('e.cd_regional = $1');
    expect(countSql).toContain('e.id_contrato = $');
    expect(countParams[0]).toBe('SUDESTE');
    expect(countParams).toContain('CTR-SE-6620');
    expect(countParams).toContain('PRORROGACAO_SEM_TETO');
    expect(countParams).toContain('PENDENTE');
  });

  it('normaliza competência DD/MM/YYYY e aplica a faixa de divergência', async () => {
    const { db, service } = createService();
    db.query
      .mockResolvedValueOnce({ rows: [{ total: '2' }] })
      .mockResolvedValueOnce({ rows: [] });

    await service.list(auditorSudeste, {
      competencia: '15/08/2025',
      divergenciaMin: 300,
      divergenciaMax: 400,
    });

    const [countSql, countParams] = db.query.mock.calls[0] as [string, unknown[]];
    expect(countSql).toContain('e.dt_competencia = $');
    expect(countSql).toContain('e.vl_divergencia >= $');
    expect(countSql).toContain('e.vl_divergencia <= $');
    expect(countParams).toContain('2025-08-15');
    expect(countParams).toContain(300);
    expect(countParams).toContain(400);
  });

  it('ordena por divergência crescente usando só coluna permitida', async () => {
    const { db, service } = createService();
    db.query
      .mockResolvedValueOnce({ rows: [{ total: '2' }] })
      .mockResolvedValueOnce({ rows: [] });

    await service.list(auditorSudeste, {
      ordenarPor: 'divergencia',
      ordem: 'asc',
    });

    const [listSql] = db.query.mock.calls[1] as [string, unknown[]];
    expect(listSql).toContain('ORDER BY e.vl_divergencia ASC, e.id_excecao');
    expect(listSql).not.toContain('DROP');
  });

  it('mantém competência decrescente como ordenação padrão', async () => {
    const { db, service } = createService();
    db.query
      .mockResolvedValueOnce({ rows: [{ total: '0' }] })
      .mockResolvedValueOnce({ rows: [] });

    await service.list(auditorSudeste, {});

    const [listSql] = db.query.mock.calls[1] as [string, unknown[]];
    expect(listSql).toContain('ORDER BY e.dt_competencia DESC, e.id_excecao');
  });

  it('recusa faixa invertida de divergência', async () => {
    const { service } = createService();

    await expect(
      service.list(auditorSudeste, {
        divergenciaMin: 500,
        divergenciaMax: 100,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('lista tipos distintos só da regional autenticada', async () => {
    const { db, service } = createService();
    db.query.mockResolvedValueOnce({
      rows: [{ tp_excecao: 'PRORROGACAO_SEM_TETO' }, { tp_excecao: 'SLA_ABAIXO_META' }],
    });

    await expect(service.listTipos(auditorSudeste)).resolves.toEqual([
      'PRORROGACAO_SEM_TETO',
      'SLA_ABAIXO_META',
    ]);

    const [sql, params] = db.query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain('cd_regional = $1');
    expect(params).toEqual(['SUDESTE']);
  });
});
