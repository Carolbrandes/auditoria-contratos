export type User = {
  id: string;
  email: string;
  name: string;
  role: string;
  regional: string;
};

export type Contract = {
  id_contrato: string;
  nr_versao: number;
  cd_regional: string;
  ds_objeto: string;
  nm_fornecedor: string;
  dt_inicio_vigencia: string;
  dt_fim_vigencia: string | null;
  vl_teto_contratual: string;
  st_contrato: string;
};

export type ExceptionItem = {
  id_excecao: string;
  id_contrato: string;
  tp_excecao: string;
  ds_resumo: string;
  vl_calculado: number;
  vl_faturado_liquido: number;
  vl_divergencia: number;
  dt_competencia: string;
  st_excecao: string;
  nm_fornecedor: string;
  ds_objeto: string;
};

export type ExceptionList = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  items: ExceptionItem[];
};

export type TimelineResponse = {
  idContrato: string;
  dataCompetencia: string;
  versaoAtiva: {
    nrVersao: number;
    inicio: string;
    fim: string | null;
    status: string;
    objeto: string;
    fornecedor: string;
    teto: number;
    categoria: string;
  } | null;
  versoes: Array<{
    nrVersao: number;
    inicio: string;
    fim: string | null;
    status: string;
    ativaNaCompetencia: boolean;
  }>;
  eventos: Array<{
    tipo: string;
    data: string;
    titulo: string;
    detalhe: string;
    versao: number | null;
  }>;
  saldo: {
    idContrato: string;
    dataReferencia: string;
    teto: number;
    consumido: number;
    saldo: number;
    saldoInicialOrigem: number | null;
  };
  categoria: {
    regra: {
      categoria: string;
      slaMetaPct: number;
      unidadePadrao: string;
      descricao: string;
    };
    servicoDuranteSuspensao: boolean;
    faturaAposEncerramento: boolean;
    prorrogacaoSemAcrescimoTeto: boolean;
  };
};

export type WorkspaceResponse = {
  categoria: TimelineResponse['categoria'];
  saldo: TimelineResponse['saldo'];
  excecao: {
    id: string;
    tipo: string;
    resumo: string;
    status: string;
    competencia: string;
  };
  timeline: TimelineResponse;
  calculo: {
    dataReferencia: string;
    regraVigencia: string;
    itemLpu: {
      codigo: string;
      descricao: string;
      unidade: string;
      valorUnitario: number;
      inicioVigencia: string;
      fimVigencia: string | null;
      versaoContrato: number;
    } | null;
    quantidade: number;
    valorCalculado: number;
    faturas: Array<{
      id: string;
      tipo: string;
      valorBruto: number;
      impactoLiquido: number;
      idBoletimRef: string | null;
      adiantamentoSemBoletim: boolean;
    }>;
    valorFaturadoLiquido: number;
    divergencia: number;
    sla: {
      pctSlaAtingido: number | null;
      meta: number;
      abaixoDaMeta: boolean;
    };
    adiantamentoSemBoletim: boolean;
  };
  clausulasVerbatim: Array<{
    id: string;
    arquivo: string;
    versao: number | null;
    texto: string;
  }>;
};
