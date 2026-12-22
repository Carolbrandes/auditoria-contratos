export type GedExtractionFacts = {
  mencionaLpuPorExecucao: boolean;
  slaMinimoPct: number | null;
  mencionaSuspensao: boolean;
  mencionaEncerramento: boolean;
  mencionaProrrogacao: boolean;
  mencionaEstorno: boolean;
  mencionaAdiantamento: boolean;
  injectionSuspected: boolean;
};

export type ExtractionRecord = {
  id_extracao: string;
  id_anexo: string | null;
  st_extracao: string;
  js_extraido: GedExtractionFacts | null;
  ds_erro: string | null;
  fl_fallback_mock: boolean;
  dt_extracao: string;
};

const STATUS_LABEL: Record<string, string> = {
  PENDENTE: 'Pendente',
  APROVADA: 'Aprovada',
  REJEITADA: 'Rejeitada',
  FALHA: 'Falha',
};

export function extractionStatusLabel(status: string): string {
  return STATUS_LABEL[status] ?? status;
}

/** Transforma o JSON da extração em frases para o auditor revisar. */
export function extractionFactLines(facts: GedExtractionFacts | null | undefined): string[] {
  if (!facts) {
    return [];
  }

  const lines: string[] = [];
  if (facts.mencionaLpuPorExecucao) {
    lines.push('LPU pela data de execução do serviço');
  }
  if (facts.slaMinimoPct != null) {
    lines.push(`SLA mínimo: ${facts.slaMinimoPct}%`);
  }
  if (facts.mencionaSuspensao) {
    lines.push('Menciona suspensão');
  }
  if (facts.mencionaEncerramento) {
    lines.push('Menciona encerramento');
  }
  if (facts.mencionaProrrogacao) {
    lines.push('Menciona prorrogação');
  }
  if (facts.mencionaEstorno) {
    lines.push('Menciona estorno');
  }
  if (facts.mencionaAdiantamento) {
    lines.push('Menciona adiantamento');
  }
  return lines;
}
