import { describe, expect, it } from 'vitest';
import { CalculationService, LpuItem } from '../../src/consolidation/calculation.service';

const calc = new CalculationService();

const lpuV1: LpuItem = {
  id_item_lpu: 'LPU-V1',
  cd_item: 'FO-12',
  ds_item: 'Fusão',
  un_medida: 'UN',
  vl_unitario: '85.0000',
  dt_inicio_vigencia: '2025-01-01',
  dt_fim_vigencia: '2025-06-30',
  nr_versao_contrato: 1,
};

const lpuV2: LpuItem = {
  id_item_lpu: 'LPU-V2',
  cd_item: 'FO-12',
  ds_item: 'Fusão',
  un_medida: 'UN',
  vl_unitario: '92.5000',
  dt_inicio_vigencia: '01/07/2025',
  dt_fim_vigencia: null,
  nr_versao_contrato: 2,
};

describe('CalculationService', () => {
  it('considera LPU com dt_fim_vigencia NULL vigente após o início', () => {
    expect(calc.isVigenteNaData('01/07/2025', null, '15/08/2025')).toBe(true);
    expect(calc.pickLpuVigente([lpuV1, lpuV2], '15/08/2025')?.vl_unitario).toBe('92.5000');
  });

  it('usa a LPU da competência, não a da versão mais nova', () => {
    expect(calc.pickLpuVigente([lpuV1, lpuV2], '10/04/2025')?.nr_versao_contrato).toBe(1);
  });

  it('se o preço antigo ficou com fim nulo, a competência escolhe o aditivo mais recente', () => {
    const antigoAberto = { ...lpuV1, dt_fim_vigencia: null };
    expect(calc.pickLpuVigente([antigoAberto, lpuV2], '15/08/2025')?.vl_unitario).toBe('92.5000');
    expect(calc.pickLpuVigente([antigoAberto, lpuV2], '10/04/2025')?.vl_unitario).toBe('85.0000');
  });

  it('trata ESTORNO positivo como impacto negativo', () => {
    expect(calc.impactoLiquido('ESTORNO', 200)).toBe(-200);
    expect(calc.impactoLiquido('ESTORNO', -200)).toBe(-200);
    expect(calc.impactoLiquido('FATURA', 9800)).toBe(9800);
  });

  it('fecha o líquido FO-12 com estorno e divergência de 350', () => {
    const breakdown = calc.buildBreakdown({
      dataExecucao: '15/08/2025',
      quantidade: 100,
      lpuItems: [lpuV1, lpuV2],
      boletimRef: 'MED-SE-1001',
      pctSlaAtingido: '99.125',
      invoices: [
        {
          id_fatura: 'FAT-SE-9001',
          id_boletim_ref: 'MED-SE-1001',
          tp_documento: 'FATURA',
          vl_faturado: '9800.00',
          dt_competencia: '2025-08-15',
        },
        {
          id_fatura: 'EST-SE-9001',
          id_boletim_ref: 'MED-SE-1001',
          tp_documento: 'ESTORNO',
          vl_faturado: '200.00',
          dt_competencia: '2025-08-28',
        },
      ],
    });

    expect(breakdown.valorCalculado).toBe(9250);
    expect(breakdown.valorFaturadoLiquido).toBe(9600);
    expect(breakdown.divergencia).toBe(350);
    expect(breakdown.sla.abaixoDaMeta).toBe(false);
  });

  it('trata id_boletim_ref NULL como adiantamento, sem LPU e sem 500', () => {
    const breakdown = calc.buildBreakdown({
      dataExecucao: '05/08/2025',
      quantidade: 220,
      lpuItems: [lpuV2],
      boletimRef: null,
      invoices: [
        {
          id_fatura: 'FAT-SE-9199',
          id_boletim_ref: null,
          tp_documento: 'FATURA',
          vl_faturado: '1500.00',
          dt_competencia: '2025-08-05',
        },
      ],
    });

    expect(breakdown.adiantamentoSemBoletim).toBe(true);
    expect(breakdown.itemLpu).toBeNull();
    expect(breakdown.quantidade).toBe(0);
    expect(breakdown.valorCalculado).toBe(0);
    expect(breakdown.divergencia).toBe(1500);
  });

  it('compara SLA bruto com 98% sem arredondar a métrica', () => {
    expect(calc.avaliarSla('97.400')).toEqual({
      pctSlaAtingido: 97.4,
      meta: 98,
      abaixoDaMeta: true,
    });
    expect(calc.avaliarSla(98).abaixoDaMeta).toBe(false);
    expect(calc.avaliarSla(null).pctSlaAtingido).toBeNull();
  });
});
