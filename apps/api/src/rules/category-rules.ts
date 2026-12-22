/**
 * Motor por categoria: o núcleo continua genérico.
 * Cada categoria só acrescenta interpretação e alertas, sem reescrever o cálculo.
 */

export type CategoryRule = {
  categoria: string;
  slaMetaPct: number;
  unidadePadrao: string;
  descricao: string;
};

export type CategoryContext = {
  categoria: string;
  statusContrato: string | null;
  tetoAtual: number | null;
  tetoAnterior: number | null;
  aposVigencia?: boolean;
};

export type CategoryAssessment = {
  regra: CategoryRule;
  servicoDuranteSuspensao: boolean;
  faturaAposEncerramento: boolean;
  prorrogacaoSemAcrescimoTeto: boolean;
};

const DEFAULT_RULE: CategoryRule = {
  categoria: 'PADRAO',
  slaMetaPct: 98,
  unidadePadrao: 'UN',
  descricao: 'Preço pela LPU da data de execução. SLA bruto contra 98%.',
};

const RULES: Record<string, CategoryRule> = {
  REDE_OPTICA: {
    categoria: 'REDE_OPTICA',
    slaMetaPct: 98,
    unidadePadrao: 'UN',
    descricao: 'Fusão e OTDR usam a LPU vigente em dt_execucao_servico, mesmo com dt_fim nulo.',
  },
  POSTES: {
    categoria: 'POSTES',
    slaMetaPct: 98,
    unidadePadrao: 'POSTE',
    descricao: 'Locação devida por poste medido. Fatura sem boletim é adiantamento.',
  },
  RADIO_ENLACE: {
    categoria: 'RADIO_ENLACE',
    slaMetaPct: 98,
    unidadePadrao: 'SITE',
    descricao: 'Durante suspensão temporária a medição não é remunerável até decisão humana.',
  },
  FAIXA_SERVIDAO: {
    categoria: 'FAIXA_SERVIDAO',
    slaMetaPct: 98,
    unidadePadrao: 'KM',
    descricao: 'Prorrogação pode estender prazo sem aumentar o teto.',
  },
  VIGILANCIA: {
    categoria: 'VIGILANCIA',
    slaMetaPct: 98,
    unidadePadrao: 'SITE',
    descricao: 'Após a data de corte, faturamento é residual e depende de decisão humana.',
  },
  DUTOS: {
    categoria: 'DUTOS',
    slaMetaPct: 98,
    unidadePadrao: 'KM',
    descricao: 'Inspeção cobrada por quilômetro medido na competência.',
  },
  CADASTRO_LOCAL: {
    categoria: 'CADASTRO_LOCAL',
    slaMetaPct: 98,
    unidadePadrao: 'UN',
    descricao: 'Contrato cadastrado no cockpit. Sem LPU de origem até haver movimento.',
  },
};

export function resolveCategoryRule(categoria: string | null | undefined): CategoryRule {
  if (!categoria) {
    return DEFAULT_RULE;
  }
  return RULES[categoria] ?? { ...DEFAULT_RULE, categoria };
}

export function assessCategory(context: CategoryContext): CategoryAssessment {
  const regra = resolveCategoryRule(context.categoria);
  const tetoAtual = context.tetoAtual ?? 0;
  const tetoAnterior = context.tetoAnterior;
  return {
    regra,
    servicoDuranteSuspensao: context.statusContrato === 'SUSPENSO',
    faturaAposEncerramento:
      context.statusContrato === 'ENCERRADO' && context.aposVigencia === true,
    prorrogacaoSemAcrescimoTeto:
      context.categoria === 'FAIXA_SERVIDAO' &&
      tetoAnterior != null &&
      tetoAtual === tetoAnterior,
  };
}
