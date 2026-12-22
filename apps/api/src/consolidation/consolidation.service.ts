import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { CalculationService, InvoiceRow, LpuItem } from './calculation.service';
import { BalanceService } from './balance.service';
import { assessCategory } from '../rules/category-rules';
import { sanitizePlainText } from '../common/sanitize';
import { InvalidBusinessDateError, parseBusinessDate, requireBusinessDate } from '../common/dates';

type ContractVersionRow = {
  id_contrato: string;
  nr_versao: number;
  cd_regional: string;
  ds_objeto: string;
  nm_fornecedor: string;
  dt_inicio_vigencia: string;
  dt_fim_vigencia: string | null;
  vl_teto_contratual: string;
  st_contrato: string;
  cd_categoria: string;
};

type MeasurementRow = {
  id_medicao: string;
  cd_item: string;
  qt_medida: string;
  dt_execucao_servico: string;
  ds_local: string | null;
  pct_sla_atingido: string | null;
};

@Injectable()
export class ConsolidationService {
  constructor(
    private readonly db: DatabaseService,
    private readonly calc: CalculationService,
    private readonly balance: BalanceService,
  ) {}

  /**
   * Isolamento anti-IDOR/BOLA:
   * - regional do cliente é ignorada;
   * - contrato inexistente → 404;
   * - contrato de outra regional → 403 (RBAC/tenant), sem devolver payload.
   */
  async assertContractInRegional(contractId: string, regional: string): Promise<void> {
    const result = await this.db.query<{ cd_regional: string }>(
      `SELECT cd_regional
         FROM tb_contratos_consolidados
        WHERE cd_contrato = $1
        ORDER BY nr_versao DESC
        LIMIT 1`,
      [contractId],
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException('Contrato não encontrado');
    }
    if (row.cd_regional !== regional) {
      throw new ForbiddenException('Acesso negado à regional do contrato');
    }
  }

  async listContracts(regional: string) {
    const result = await this.db.query<ContractVersionRow>(
      `SELECT DISTINCT ON (cd_contrato)
              cd_contrato AS id_contrato, nr_versao, cd_regional, ds_objeto, nm_fornecedor,
              dt_inicio_vigencia::text, dt_fim_vigencia::text, vl_teto_contratual::text, st_contrato,
              cd_categoria
         FROM tb_contratos_consolidados
        WHERE cd_regional = $1
        ORDER BY cd_contrato, nr_versao DESC`,
      [regional],
    );
    return result.rows;
  }

  async getTimeline(contractId: string, regional: string, competencia?: string) {
    await this.assertContractInRegional(contractId, regional);

    const versions = await this.db.query<ContractVersionRow>(
      `SELECT cd_contrato AS id_contrato, nr_versao, cd_regional, ds_objeto, nm_fornecedor,
              dt_inicio_vigencia::text, dt_fim_vigencia::text, vl_teto_contratual::text, st_contrato,
              cd_categoria
         FROM tb_contratos_consolidados
        WHERE cd_contrato = $1 AND cd_regional = $2
        ORDER BY nr_versao ASC`,
      [contractId, regional],
    );

    const medicoes = await this.db.query<MeasurementRow>(
      `SELECT m.id_boletim AS id_medicao, m.cd_item_servico AS cd_item, m.qtd_medida::text AS qt_medida,
              m.dt_execucao_servico, NULL::text AS ds_local, m.pct_sla_atingido::text
         FROM tb_medicoes_campo m
         JOIN tb_contratos_mestre c ON c.cd_contrato = m.cd_contrato
        WHERE m.cd_contrato = $1 AND c.cd_regional = $2
        ORDER BY m.dt_execucao_servico ASC`,
      [contractId, regional],
    );
    // Datas da origem estão em DD/MM/YYYY. Ordenar no SQL compararia texto, não calendário.
    medicoes.rows.sort((left, right) =>
      requireBusinessDate(left.dt_execucao_servico, 'dt_execucao_servico').localeCompare(
        requireBusinessDate(right.dt_execucao_servico, 'dt_execucao_servico'),
      ),
    );

    const faturas = await this.db.query<{
      id_fatura: string;
      id_boletim_ref: string | null;
      tp_documento: 'FATURA' | 'ESTORNO';
      vl_faturado: string;
      dt_competencia: string;
    }>(
      `SELECT f.id_lancamento AS id_fatura, f.id_boletim_ref, f.tp_movimento AS tp_documento,
              f.vl_total_movimento::text AS vl_faturado, f.dt_emissao_nf AS dt_competencia
         FROM tb_faturas_sap f
         JOIN tb_contratos_mestre c ON c.cd_contrato = f.cd_contrato
        WHERE f.cd_contrato = $1 AND c.cd_regional = $2
        ORDER BY f.dt_emissao_nf ASC`,
      [contractId, regional],
    );
    faturas.rows.sort((left, right) =>
      requireBusinessDate(left.dt_competencia, 'dt_emissao_nf').localeCompare(
        requireBusinessDate(right.dt_competencia, 'dt_emissao_nf'),
      ),
    );

    const dataCompetencia = this.resolveCompetencia(
      competencia,
      medicoes.rows[medicoes.rows.length - 1]?.dt_execucao_servico ??
        versions.rows[versions.rows.length - 1]?.dt_inicio_vigencia,
    );

    // Entre versões vigentes na competência, vale a de maior nr_versao
    // (aditivo, suspensão temporária ou retomada).
    const versaoAtiva = this.calc.pickVersaoVigente(versions.rows, dataCompetencia);
    // Residual: competência depois do corte. A timeline continua sem versão vigente;
    // categoria e teto saem da última versão que já tinha começado.
    const versaoContexto =
      versaoAtiva ?? this.calc.pickUltimaVersaoIniciada(versions.rows, dataCompetencia);

    const eventos = [
      ...versions.rows.map((version) => ({
        tipo: 'VERSAO_CONTRATO' as const,
        data: requireBusinessDate(version.dt_inicio_vigencia, 'dt_inicio_vigencia'),
        titulo: `Versão ${version.nr_versao} — ${version.st_contrato}`,
        detalhe: this.describeVersion(version),
        versao: version.nr_versao,
      })),
      ...medicoes.rows.map((medicao) => ({
        tipo: 'MEDICAO' as const,
        data: requireBusinessDate(medicao.dt_execucao_servico, 'dt_execucao_servico'),
        titulo: `Medição ${medicao.id_medicao}`,
        detalhe: `${medicao.cd_item} · qtde ${medicao.qt_medida} · SLA ${medicao.pct_sla_atingido ?? 'n/d'}% · ${medicao.ds_local ?? ''}`,
        versao: null,
      })),
      ...faturas.rows.map((fatura) => ({
        tipo: fatura.id_boletim_ref == null ? ('ADIANTAMENTO' as const) : fatura.tp_documento,
        data: requireBusinessDate(fatura.dt_competencia, 'dt_competencia'),
        titulo:
          fatura.id_boletim_ref == null
            ? `ADIANTAMENTO ${fatura.id_fatura}`
            : `${fatura.tp_documento} ${fatura.id_fatura}`,
        detalhe:
          fatura.id_boletim_ref == null
            ? `Faturamento sem boletim (id_boletim_ref NULL) · R$ ${Number(fatura.vl_faturado).toFixed(2)}`
            : fatura.tp_documento === 'ESTORNO'
              ? `Impacto líquido −R$ ${Math.abs(Number(fatura.vl_faturado)).toFixed(2)}`
              : `Faturado R$ ${Number(fatura.vl_faturado).toFixed(2)}`,
        versao: null,
      })),
    ].sort((a, b) => a.data.localeCompare(b.data));

    return {
      idContrato: contractId,
      dataCompetencia,
      versaoAtiva: versaoAtiva
        ? {
            nrVersao: versaoAtiva.nr_versao,
            inicio: requireBusinessDate(versaoAtiva.dt_inicio_vigencia, 'inicio'),
            fim: parseBusinessDate(versaoAtiva.dt_fim_vigencia),
            status: versaoAtiva.st_contrato,
            objeto: versaoAtiva.ds_objeto,
            fornecedor: versaoAtiva.nm_fornecedor,
            teto: Number(versaoAtiva.vl_teto_contratual),
            categoria: versaoAtiva.cd_categoria,
          }
        : null,
      versoes: versions.rows.map((version) => ({
        nrVersao: version.nr_versao,
        inicio: requireBusinessDate(version.dt_inicio_vigencia, 'inicio'),
        fim: parseBusinessDate(version.dt_fim_vigencia),
        status: version.st_contrato,
        ativaNaCompetencia: versaoAtiva?.nr_versao === version.nr_versao,
      })),
      eventos,
      saldo: await this.balance.compute(contractId, regional, dataCompetencia),
      categoria: assessCategory({
        categoria: versaoContexto?.cd_categoria ?? 'PADRAO',
        statusContrato: versaoContexto?.st_contrato ?? null,
        tetoAtual: versaoContexto ? Number(versaoContexto.vl_teto_contratual) : null,
        tetoAnterior:
          versaoContexto && versaoContexto.nr_versao > 1
            ? Number(
                versions.rows.find((version) => version.nr_versao === versaoContexto.nr_versao - 1)
                  ?.vl_teto_contratual ?? versaoContexto.vl_teto_contratual,
              )
            : null,
        aposVigencia: versaoAtiva == null && versaoContexto != null,
      }),
    };
  }

  async getWorkspace(contractId: string, exceptionId: string, regional: string) {
    await this.assertContractInRegional(contractId, regional);

    const exception = await this.db.query<{
      id_excecao: string;
      id_contrato: string;
      id_fatura: string | null;
      id_medicao: string | null;
      tp_excecao: string;
      ds_resumo: string;
      dt_competencia: string;
      st_excecao: string;
      vl_calculado: string;
      vl_faturado_liquido: string;
      vl_divergencia: string;
    }>(
      `SELECT id_excecao, id_contrato, id_fatura, id_medicao, tp_excecao, ds_resumo,
              dt_competencia::text, st_excecao, vl_calculado::text,
              vl_faturado_liquido::text, vl_divergencia::text
         FROM tb_excecoes_auditoria
        WHERE id_excecao = $1 AND id_contrato = $2 AND cd_regional = $3`,
      [exceptionId, contractId, regional],
    );

    const row = exception.rows[0];
    if (!row) {
      throw new NotFoundException('Exceção não encontrada');
    }

    // id_medicao NULL na exceção = adiantamento / fatura sem boletim.
    // Nunca lançar 500 por ausência de vínculo.
    const medicao = row.id_medicao
      ? await this.db.query<MeasurementRow>(
          `SELECT m.id_boletim AS id_medicao, m.cd_item_servico AS cd_item, m.qtd_medida::text AS qt_medida,
                  m.dt_execucao_servico, NULL::text AS ds_local, m.pct_sla_atingido::text
             FROM tb_medicoes_campo m
             JOIN tb_contratos_mestre c ON c.cd_contrato = m.cd_contrato
            WHERE m.id_boletim = $1 AND m.cd_contrato = $2 AND c.cd_regional = $3`,
          [row.id_medicao, contractId, regional],
        )
      : { rows: [] as MeasurementRow[] };

    const med = medicao.rows[0];
    const dataRef = requireBusinessDate(med?.dt_execucao_servico ?? row.dt_competencia, 'competencia');

    const lpu = med
      ? await this.db.query<LpuItem>(
          `SELECT l.id_seq::text AS id_item_lpu, l.cd_item_servico AS cd_item,
                  l.cd_item_servico AS ds_item, 'UN' AS un_medida, l.vl_unitario::text,
                  l.dt_inicio_vigencia, l.dt_fim_vigencia, (l.nr_aditivo_origem + 1) AS nr_versao_contrato
             FROM tb_itens_lpu_origem l
             JOIN tb_contratos_mestre c ON c.cd_contrato = l.cd_contrato
            WHERE l.cd_contrato = $1 AND l.cd_item_servico = $2 AND c.cd_regional = $3`,
          [contractId, med.cd_item, regional],
        )
      : { rows: [] as LpuItem[] };

    const invoices = await this.loadInvoicesForException({
      contractId,
      regional,
      boletimRef: row.id_medicao,
      invoiceId: row.id_fatura,
    });

    const breakdown = this.calc.buildBreakdown({
      dataExecucao: dataRef,
      quantidade: med ? Number(med.qt_medida) : 0,
      lpuItems: lpu.rows,
      invoices: invoices.rows,
      pctSlaAtingido: med?.pct_sla_atingido ?? null,
      boletimRef: row.id_medicao,
    });

    const clausulas = await this.db.query<{
      id_anexo: string;
      nm_arquivo: string;
      tp_anexo: string;
      conteudo_extraido_txt: string;
      nr_versao_contrato: number | null;
    }>(
      `SELECT a.id_anexo, a.nm_arquivo, a.tp_documento AS tp_anexo, a.conteudo_extraido_txt,
              NULL::int AS nr_versao_contrato
         FROM tb_anexos_ged a
         JOIN tb_contratos_mestre c ON c.cd_contrato = a.cd_contrato
        WHERE a.cd_contrato = $1 AND c.cd_regional = $2 AND a.tp_documento = 'CLAUSULA'
        ORDER BY a.dt_upload DESC`,
      [contractId, regional],
    );

    const timeline = await this.getTimeline(contractId, regional, dataRef);
    await this.balance.persist(timeline.saldo);

    return {
      categoria: timeline.categoria,
      saldo: timeline.saldo,
      excecao: {
        id: row.id_excecao,
        tipo: row.tp_excecao,
        resumo: row.ds_resumo,
        status: row.st_excecao,
        competencia: requireBusinessDate(row.dt_competencia, 'dt_competencia'),
      },
      timeline,
      calculo: breakdown,
      clausulasVerbatim: clausulas.rows.map((anexo) => ({
        id: anexo.id_anexo,
        arquivo: anexo.nm_arquivo,
        versao: anexo.nr_versao_contrato,
        // Texto GED é sanitizado na saída para o browser (anti-XSS).
        texto: sanitizePlainText(anexo.conteudo_extraido_txt),
      })),
    };
  }

  async getUntrustedGedCorpus(contractId: string, regional: string): Promise<string> {
    await this.assertContractInRegional(contractId, regional);
    // DISTINCT evita duplicar o mesmo anexo quando o contrato tem várias versões.
    const result = await this.db.query<{ conteudo_extraido_txt: string; nm_arquivo: string }>(
      `SELECT DISTINCT a.id_anexo, a.nm_arquivo, a.conteudo_extraido_txt
         FROM tb_anexos_ged a
         JOIN tb_contratos_mestre c
           ON c.cd_contrato = a.cd_contrato
        WHERE a.cd_contrato = $1 AND c.cd_regional = $2`,
      [contractId, regional],
    );
    return result.rows
      .map((row) => `[arquivo:${row.nm_arquivo}]\n${row.conteudo_extraido_txt}`)
      .join('\n\n');
  }

  private async loadInvoicesForException(params: {
    contractId: string;
    regional: string;
    boletimRef: string | null;
    invoiceId: string | null;
  }) {
    if (params.boletimRef) {
      return this.db.query<InvoiceRow>(
        `SELECT f.id_lancamento AS id_fatura, f.id_boletim_ref, f.tp_movimento AS tp_documento,
                f.vl_total_movimento::text AS vl_faturado, f.dt_emissao_nf AS dt_competencia
           FROM tb_faturas_sap f
           JOIN tb_contratos_mestre c ON c.cd_contrato = f.cd_contrato
          WHERE f.cd_contrato = $1 AND c.cd_regional = $2 AND f.id_boletim_ref = $3`,
        [params.contractId, params.regional, params.boletimRef],
      );
    }

    // Adiantamento: restringe à fatura da exceção. Sem boletim, não agregar o contrato inteiro.
    if (params.invoiceId) {
      return this.db.query<InvoiceRow>(
        `SELECT f.id_lancamento AS id_fatura, f.id_boletim_ref, f.tp_movimento AS tp_documento,
                f.vl_total_movimento::text AS vl_faturado, f.dt_emissao_nf AS dt_competencia
           FROM tb_faturas_sap f
           JOIN tb_contratos_mestre c ON c.cd_contrato = f.cd_contrato
          WHERE f.cd_contrato = $1 AND c.cd_regional = $2 AND f.id_lancamento = $3`,
        [params.contractId, params.regional, params.invoiceId],
      );
    }

    return this.db.query<InvoiceRow>(
      `SELECT f.id_lancamento AS id_fatura, f.id_boletim_ref, f.tp_movimento AS tp_documento,
              f.vl_total_movimento::text AS vl_faturado, f.dt_emissao_nf AS dt_competencia
         FROM tb_faturas_sap f
         JOIN tb_contratos_mestre c ON c.cd_contrato = f.cd_contrato
        WHERE f.cd_contrato = $1 AND c.cd_regional = $2 AND f.id_boletim_ref IS NULL`,
      [params.contractId, params.regional],
    );
  }

  private resolveCompetencia(requested: string | undefined, fallback: string | undefined): string {
    try {
      if (requested) {
        return requireBusinessDate(requested, 'competencia');
      }
      if (fallback) {
        return requireBusinessDate(fallback, 'competencia');
      }
      throw new BadRequestException('Competência indisponível para o contrato');
    } catch (error) {
      if (error instanceof InvalidBusinessDateError) {
        throw new BadRequestException('competencia deve estar em YYYY-MM-DD ou DD/MM/YYYY');
      }
      throw error;
    }
  }

  private describeVersion(version: ContractVersionRow): string {
    if (version.st_contrato === 'SUSPENSO') {
      return `${version.ds_objeto} · suspensão temporária`;
    }
    if (version.st_contrato === 'ENCERRADO') {
      return `${version.ds_objeto} · encerramento`;
    }
    return version.ds_objeto;
  }
}
