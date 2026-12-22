import { describe, expect, it } from 'vitest';
import { consolidateContract } from '../../../../scripts/lib/consolidate-origin.mjs';

describe('consolidateContract', () => {
  it('transforma aditivo de preço em duas versões sem alterar o saldo inicial', () => {
    const versions = consolidateContract({
      cd_contrato: 'CTR-SE-8841',
      cd_categoria: 'REDE_OPTICA',
      cd_regional: 'SUDESTE',
      dt_inicio_orig: '01/01/2025',
      dt_fim_orig: '30/06/2025',
      dt_prorrogacao_fim: null,
      vl_teto_inicial: '1800000',
      vl_aditivo_1: '300000',
      vl_aditivo_2: '0',
      ds_obs_juridica:
        'FORNECEDOR: FibraSul Engenharia Ltda\nOBJETO: Manutenção de rede óptica metropolitana\nADITIVO 1 01/07/2025',
    });

    expect(versions).toHaveLength(2);
    expect(versions[0]).toEqual(
      expect.objectContaining({
        nr_versao: 1,
        dt_inicio_vigencia: '2025-01-01',
        dt_fim_vigencia: '2025-06-30',
        vl_teto_contratual: 1800000,
      }),
    );
    expect(versions[1]).toEqual(
      expect.objectContaining({
        nr_versao: 2,
        dt_inicio_vigencia: '2025-07-01',
        dt_fim_vigencia: null,
        vl_teto_contratual: 2100000,
        st_contrato: 'VIGENTE',
      }),
    );
  });

  it('lê suspensão e encerramento em ds_obs_juridica', () => {
    const suspenso = consolidateContract({
      cd_contrato: 'CTR-SE-5500',
      cd_categoria: 'RADIO_ENLACE',
      cd_regional: 'SUDESTE',
      dt_inicio_orig: '01/01/2025',
      dt_fim_orig: '31/12/2025',
      dt_prorrogacao_fim: null,
      vl_teto_inicial: '900000',
      vl_aditivo_1: '0',
      vl_aditivo_2: '0',
      ds_obs_juridica: 'FORNECEDOR: EnlaceCampo Ltda\nOBJETO: Rádio\nSUSPENSAO 01/04/2025-30/06/2025',
    });
    expect(suspenso.map((item) => item.st_contrato)).toEqual(['ENCERRADO', 'SUSPENSO', 'VIGENTE']);

    const encerrado = consolidateContract({
      cd_contrato: 'CTR-SE-3301',
      cd_categoria: 'VIGILANCIA',
      cd_regional: 'SUDESTE',
      dt_inicio_orig: '01/02/2025',
      dt_fim_orig: '31/12/2025',
      dt_prorrogacao_fim: null,
      vl_teto_inicial: '360000',
      vl_aditivo_1: '0',
      vl_aditivo_2: '0',
      ds_obs_juridica: 'FORNECEDOR: GuardaSite S.A.\nOBJETO: Vigilância\nENCERRAMENTO 15/05/2025',
    });
    expect(encerrado).toHaveLength(1);
    expect(encerrado[0].dt_fim_vigencia).toBe('2025-05-15');
    expect(encerrado[0].st_contrato).toBe('ENCERRADO');
  });

  it('prorrogação usa dt_prorrogacao_fim e mantém o teto', () => {
    const versions = consolidateContract({
      cd_contrato: 'CTR-SE-6620',
      cd_categoria: 'FAIXA_SERVIDAO',
      cd_regional: 'SUDESTE',
      dt_inicio_orig: '01/01/2025',
      dt_fim_orig: '30/06/2025',
      dt_prorrogacao_fim: '31/12/2025',
      vl_teto_inicial: '500000',
      vl_aditivo_1: '0',
      vl_aditivo_2: '0',
      ds_obs_juridica: 'FORNECEDOR: FaixaLimpa ME\nOBJETO: Faixa\nPRORROGACAO 01/07/2025',
    });
    expect(versions[1]).toEqual(
      expect.objectContaining({
        dt_inicio_vigencia: '2025-07-01',
        dt_fim_vigencia: '2025-12-31',
        vl_teto_contratual: 500000,
      }),
    );
  });
});
