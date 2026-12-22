import { describe, expect, it } from 'vitest';
import { buildExceptionsQuery } from '../../src/lib/exceptions-query';
import { queryKeys } from '../../src/lib/query-keys';

describe('consulta da fila para o cache do React Query', () => {
  it('serializa filtros, máscara de real e ordenação na mesma chave', () => {
    const query = buildExceptionsQuery({
      page: 2,
      ordenarPor: 'divergencia',
      ordem: 'asc',
      filters: {
        contrato: ' ctr-se-6620 ',
        tipo: 'PRORROGACAO_SEM_TETO',
        competencia: '2025-08-18',
        divergenciaMin: '300,00',
        divergenciaMax: '400,00',
        status: 'PENDENTE',
      },
    });

    expect(query).toContain('page=2');
    expect(query).toContain('contrato=CTR-SE-6620');
    expect(query).toContain('divergenciaMin=300');
    expect(query).toContain('divergenciaMax=400');
    expect(query).toContain('ordenarPor=divergencia');
    expect(queryKeys.exceptions(query)).toEqual(['exceptions', query]);
  });
});
