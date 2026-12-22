import { Injectable } from '@nestjs/common';
import { InvoiceType } from '../common/types';
import { parseBusinessDate, requireBusinessDate } from '../common/dates';

/** Meta contratual de SLA. A métrica de origem nunca é arredondada nem reescrita. */
export const SLA_TARGET_PCT = 98;

export type LpuItem = {
  id_item_lpu: string;
  cd_item: string;
  ds_item: string;
  un_medida: string;
  vl_unitario: string;
  dt_inicio_vigencia: string;
  dt_fim_vigencia: string | null;
  nr_versao_contrato: number;
};

export type InvoiceRow = {
  id_fatura: string;
  id_boletim_ref: string | null;
  tp_documento: InvoiceType;
  vl_faturado: string;
  dt_competencia: string;
};

export type SlaSnapshot = {
  /** Valor bruto lido de tb_medicoes_campo.pct_sla_atingido — somente leitura. */
  pctSlaAtingido: number | null;
  meta: number;
  abaixoDaMeta: boolean;
};

export type CalculationBreakdown = {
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
    tipo: InvoiceType;
    valorBruto: number;
    impactoLiquido: number;
    idBoletimRef: string | null;
    adiantamentoSemBoletim: boolean;
  }>;
  valorFaturadoLiquido: number;
  divergencia: number;
  sla: SlaSnapshot;
  adiantamentoSemBoletim: boolean;
};

@Injectable()
export class CalculationService {
  /**
   * Vigência na data de execução do serviço (competência operacional).
   * dt_fim_vigencia NULL = item/contrato ainda vigente a partir do início.
   * Datas DD/MM/YYYY e ISO são normalizadas antes da comparação.
   */
  isVigenteNaData(inicio: string, fim: string | null, dataRef: string): boolean {
    const inicioIso = requireBusinessDate(inicio, 'dt_inicio_vigencia');
    const dataIso = requireBusinessDate(dataRef, 'data_referencia');
    if (dataIso < inicioIso) {
      return false;
    }
    const fimIso = parseBusinessDate(fim);
    if (fimIso === null) {
      return true;
    }
    return dataIso <= fimIso;
  }

  /**
   * ESTORNO no SAP frequentemente chega com valor positivo.
   * O impacto no líquido é sempre negativo, independentemente do sinal de origem.
   */
  impactoLiquido(tipo: InvoiceType, valor: number): number {
    const absoluto = Math.abs(valor);
    return tipo === 'ESTORNO' ? -absoluto : absoluto;
  }

  pickLpuVigente(items: LpuItem[], dataExecucao: string): LpuItem | null {
    const dataIso = requireBusinessDate(dataExecucao, 'dt_execucao_servico');
    const vigentes = items.filter((item) =>
      this.isVigenteNaData(item.dt_inicio_vigencia, item.dt_fim_vigencia, dataIso),
    );
    if (vigentes.length === 0) {
      return null;
    }
    // Se o aditivo novo não fechou o fim do preço antigo, os dois intervalos
    // podem estar abertos. Vale o início mais recente que ainda cobre a competência.
    vigentes.sort((a, b) => {
      const inicio = requireBusinessDate(b.dt_inicio_vigencia, 'lpu.inicio').localeCompare(
        requireBusinessDate(a.dt_inicio_vigencia, 'lpu.inicio'),
      );
      if (inicio !== 0) {
        return inicio;
      }
      return b.nr_versao_contrato - a.nr_versao_contrato;
    });
    return vigentes[0];
  }

  pickVersaoVigente<T extends { nr_versao: number; dt_inicio_vigencia: string; dt_fim_vigencia: string | null }>(
    versions: T[],
    dataRef: string,
  ): T | null {
    const vigentes = versions.filter((version) =>
      this.isVigenteNaData(version.dt_inicio_vigencia, version.dt_fim_vigencia, dataRef),
    );
    if (vigentes.length === 0) {
      return null;
    }
    vigentes.sort((a, b) => b.nr_versao - a.nr_versao);
    return vigentes[0];
  }

  /**
   * Depois do corte o contrato não tem versão vigente, mas o teto e a categoria
   * da última versão ainda valem para o residual. Sem isso o saldo zera o teto.
   */
  pickUltimaVersaoIniciada<T extends { nr_versao: number; dt_inicio_vigencia: string }>(
    versions: T[],
    dataRef: string,
  ): T | null {
    const dataIso = requireBusinessDate(dataRef, 'data_referencia');
    const iniciadas = versions.filter((version) => {
      const inicioIso = requireBusinessDate(version.dt_inicio_vigencia, 'dt_inicio_vigencia');
      return inicioIso <= dataIso;
    });
    if (iniciadas.length === 0) {
      return null;
    }
    iniciadas.sort((a, b) => b.nr_versao - a.nr_versao);
    return iniciadas[0];
  }

  /**
   * Compara o percentual bruto com a meta de 98%.
   * Não arredonda, não converte para fração e não grava de volta na origem.
   */
  avaliarSla(pctSlaAtingido: string | number | null | undefined): SlaSnapshot {
    if (pctSlaAtingido === null || pctSlaAtingido === undefined || pctSlaAtingido === '') {
      return { pctSlaAtingido: null, meta: SLA_TARGET_PCT, abaixoDaMeta: false };
    }
    const bruto = typeof pctSlaAtingido === 'number' ? pctSlaAtingido : Number(pctSlaAtingido);
    if (!Number.isFinite(bruto)) {
      return { pctSlaAtingido: null, meta: SLA_TARGET_PCT, abaixoDaMeta: false };
    }
    return {
      pctSlaAtingido: bruto,
      meta: SLA_TARGET_PCT,
      abaixoDaMeta: bruto < SLA_TARGET_PCT,
    };
  }

  roundMoney(value: number): number {
    return Math.round(value * 100) / 100;
  }

  buildBreakdown(params: {
    dataExecucao: string;
    quantidade: number;
    lpuItems: LpuItem[];
    invoices: InvoiceRow[];
    pctSlaAtingido?: string | number | null;
    boletimRef?: string | null;
  }): CalculationBreakdown {
    const dataReferencia = requireBusinessDate(params.dataExecucao, 'dt_execucao_servico');
    const adiantamentoSemBoletim = params.boletimRef == null;
    const lpu = adiantamentoSemBoletim ? null : this.pickLpuVigente(params.lpuItems, dataReferencia);
    const unitario = lpu ? Number(lpu.vl_unitario) : 0;
    const quantidade = adiantamentoSemBoletim ? 0 : params.quantidade;
    const valorCalculado = this.roundMoney(quantidade * unitario);

    const faturas = params.invoices.map((invoice) => {
      const bruto = Number(invoice.vl_faturado);
      const semBoletim = invoice.id_boletim_ref == null;
      return {
        id: invoice.id_fatura,
        tipo: invoice.tp_documento,
        valorBruto: bruto,
        impactoLiquido: this.impactoLiquido(invoice.tp_documento, bruto),
        idBoletimRef: invoice.id_boletim_ref,
        adiantamentoSemBoletim: semBoletim,
      };
    });

    const valorFaturadoLiquido = this.roundMoney(
      faturas.reduce((acc, item) => acc + item.impactoLiquido, 0),
    );

    return {
      dataReferencia,
      regraVigencia:
        'Preço e versão contratual resolvem-se por dt_execucao_servico (ISO ou DD/MM/YYYY). LPU com dt_fim_vigencia NULL permanece vigente. ESTORNO positivo entra com sinal negativo. Fatura com id_boletim_ref NULL é adiantamento/faturamento desvinculado. SLA usa o pct_sla_atingido bruto contra a meta de 98%, sem alterar a origem.',
      itemLpu: lpu
        ? {
            codigo: lpu.cd_item,
            descricao: lpu.ds_item,
            unidade: lpu.un_medida,
            valorUnitario: Number(lpu.vl_unitario),
            inicioVigencia: requireBusinessDate(lpu.dt_inicio_vigencia, 'lpu.inicio'),
            fimVigencia: parseBusinessDate(lpu.dt_fim_vigencia),
            versaoContrato: lpu.nr_versao_contrato,
          }
        : null,
      quantidade,
      valorCalculado,
      faturas,
      valorFaturadoLiquido,
      divergencia: this.roundMoney(valorFaturadoLiquido - valorCalculado),
      sla: this.avaliarSla(params.pctSlaAtingido),
      adiantamentoSemBoletim,
    };
  }
}
