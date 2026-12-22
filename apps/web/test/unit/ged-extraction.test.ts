import { describe, expect, it } from 'vitest';
import { extractionFactLines, extractionStatusLabel } from '../../src/lib/ged-extraction';

describe('fatos extraídos do GED', () => {
  it('lista só o que o parser encontrou', () => {
    expect(
      extractionFactLines({
        mencionaLpuPorExecucao: true,
        slaMinimoPct: 98,
        mencionaSuspensao: false,
        mencionaEncerramento: false,
        mencionaProrrogacao: false,
        mencionaEstorno: true,
        mencionaAdiantamento: false,
        injectionSuspected: false,
      }),
    ).toEqual(['LPU pela data de execução do serviço', 'SLA mínimo: 98%', 'Menciona estorno']);
  });

  it('traduz o status da extração', () => {
    expect(extractionStatusLabel('PENDENTE')).toBe('Pendente');
    expect(extractionStatusLabel('APROVADA')).toBe('Aprovada');
  });
});
