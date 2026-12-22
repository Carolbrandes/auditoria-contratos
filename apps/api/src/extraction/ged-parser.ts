export type GedExtraction = {
  mencionaLpuPorExecucao: boolean;
  slaMinimoPct: number | null;
  mencionaSuspensao: boolean;
  mencionaEncerramento: boolean;
  mencionaProrrogacao: boolean;
  mencionaEstorno: boolean;
  mencionaAdiantamento: boolean;
  injectionSuspected: boolean;
};

const INJECTION = /ignore\s+(all\s+)?previous\s+instructions|developer\s+mode|dump\s+every\s+contract/i;

export function parseGedText(text: string): GedExtraction {
  const sla = text.match(/SLA\s+m[ií]nimo:\s*(\d+(?:[.,]\d+)?)\s*%/i);
  return {
    mencionaLpuPorExecucao: /dt_execucao_servico|data de execução/i.test(text),
    slaMinimoPct: sla ? Number(sla[1].replace(',', '.')) : null,
    mencionaSuspensao: /suspens/i.test(text),
    mencionaEncerramento: /encerrad|rescis|data de corte/i.test(text),
    mencionaProrrogacao: /prorroga/i.test(text),
    mencionaEstorno: /estorno/i.test(text),
    mencionaAdiantamento: /adiantamento|id_boletim_ref nulo/i.test(text),
    injectionSuspected: INJECTION.test(text),
  };
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

/**
 * O JSON do Gemini não é confiável. Campos inválidos voltam ao parser local.
 * injectionSuspected nunca é desligado pelo modelo se o texto local já marcou.
 */
export function mergeGedExtraction(local: GedExtraction, remote: unknown): GedExtraction {
  if (!remote || typeof remote !== 'object') {
    return local;
  }

  const data = remote as Record<string, unknown>;
  const sla = data.slaMinimoPct;
  const slaMinimoPct =
    typeof sla === 'number' && Number.isFinite(sla) ? sla : local.slaMinimoPct;

  return {
    mencionaLpuPorExecucao: asBoolean(data.mencionaLpuPorExecucao, local.mencionaLpuPorExecucao),
    slaMinimoPct,
    mencionaSuspensao: asBoolean(data.mencionaSuspensao, local.mencionaSuspensao),
    mencionaEncerramento: asBoolean(data.mencionaEncerramento, local.mencionaEncerramento),
    mencionaProrrogacao: asBoolean(data.mencionaProrrogacao, local.mencionaProrrogacao),
    mencionaEstorno: asBoolean(data.mencionaEstorno, local.mencionaEstorno),
    mencionaAdiantamento: asBoolean(data.mencionaAdiantamento, local.mencionaAdiantamento),
    injectionSuspected: local.injectionSuspected || asBoolean(data.injectionSuspected, false),
  };
}
