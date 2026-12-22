import 'reflect-metadata';
import { describe, expect, it } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateContractDto, UpdateContractDto } from '../../src/contracts/dto/upsert-contract.dto';

describe('CreateContractDto', () => {
  it('aceita cadastro completo e converte o teto', async () => {
    const dto = plainToInstance(CreateContractDto, {
      idContrato: 'CTR-SE-9000',
      objeto: 'Manutenção de fibra',
      fornecedor: 'FibraSul',
      inicioVigencia: '01/01/2025',
      teto: '1500.5',
      status: 'VIGENTE',
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
    expect(dto.teto).toBe(1500.5);
  });

  it('recusa código inválido e status fora da lista', async () => {
    const dto = plainToInstance(CreateContractDto, {
      idContrato: '??',
      objeto: 'ab',
      fornecedor: 'X',
      inicioVigencia: '2025/01/01',
      teto: -1,
      status: 'ATIVO',
    });
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });
});

describe('UpdateContractDto', () => {
  it('aceita alteração sem o código do contrato', async () => {
    const dto = plainToInstance(UpdateContractDto, {
      objeto: 'Objeto alterado do contrato',
      fornecedor: 'Fornecedor Novo',
      inicioVigencia: '2025-02-01',
      fimVigencia: '2025-12-31',
      teto: 2000,
      status: 'SUSPENSO',
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });
});
