import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ListExceptionsDto } from '../../src/exceptions/dto/list-exceptions.dto';

async function validateQuery(query: Record<string, unknown>) {
  const dto = plainToInstance(ListExceptionsDto, query);
  const errors = await validate(dto);
  return { dto, errors };
}

describe('ListExceptionsDto', () => {
  it('aceita os filtros da fila e converte divergência e paginação', async () => {
    const { dto, errors } = await validateQuery({
      status: 'PENDENTE',
      tipo: 'PRORROGACAO_SEM_TETO',
      contrato: 'CTR-SE-6620',
      competencia: '18/08/2025',
      divergenciaMin: '0',
      divergenciaMax: '350.5',
      page: '1',
      pageSize: '10',
    });

    expect(errors).toHaveLength(0);
    expect(dto.divergenciaMin).toBe(0);
    expect(dto.divergenciaMax).toBe(350.5);
    expect(dto.page).toBe(1);
    expect(dto.pageSize).toBe(10);
  });

  it('aceita competência ISO', async () => {
    const { errors } = await validateQuery({ competencia: '2025-08-18' });
    expect(errors).toHaveLength(0);
  });

  it('recusa status fora do domínio da fila', async () => {
    const { errors } = await validateQuery({ status: 'ABERTA' });
    expect(errors.some((error) => error.property === 'status')).toBe(true);
  });

  it('recusa competência em formato inválido', async () => {
    const { errors } = await validateQuery({ competencia: '2025/08/18' });
    expect(errors.some((error) => error.property === 'competencia')).toBe(true);
  });

  it('aceita ordenação por competência ou divergência', async () => {
    const { errors } = await validateQuery({ ordenarPor: 'divergencia', ordem: 'asc' });
    expect(errors).toHaveLength(0);
  });

  it('recusa coluna ou direção de ordenação fora da lista', async () => {
    const coluna = await validateQuery({ ordenarPor: 'id_excecao' });
    const direcao = await validateQuery({ ordem: 'maior' });
    expect(coluna.errors.some((error) => error.property === 'ordenarPor')).toBe(true);
    expect(direcao.errors.some((error) => error.property === 'ordem')).toBe(true);
  });

  it('recusa divergência não numérica e página inválida', async () => {
    const faixa = await validateQuery({ divergenciaMin: 'abc' });
    const pagina = await validateQuery({ page: '0', pageSize: '99' });

    expect(faixa.errors.some((error) => error.property === 'divergenciaMin')).toBe(true);
    expect(pagina.errors.some((error) => error.property === 'page')).toBe(true);
    expect(pagina.errors.some((error) => error.property === 'pageSize')).toBe(true);
  });
});
