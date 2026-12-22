import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { parseBusinessDate, requireBusinessDate } from '../common/dates';
import { CalculationService } from './calculation.service';

export type BalanceSnapshot = {
  idContrato: string;
  dataReferencia: string;
  teto: number;
  consumido: number;
  saldo: number;
  saldoInicialOrigem: number | null;
};

@Injectable()
export class BalanceService {
  constructor(
    private readonly db: DatabaseService,
    private readonly calc: CalculationService,
  ) {}

  /**
   * Saldo = teto da versão vigente na data − líquido faturado até essa data.
   * ESTORNO positivo da origem entra negativo. A origem não é regravada.
   */
  async compute(contractId: string, regional: string, competencia?: string): Promise<BalanceSnapshot> {
    const versions = await this.db.query<{
      nr_versao: number;
      dt_inicio_vigencia: string;
      dt_fim_vigencia: string | null;
      vl_teto_contratual: string;
    }>(
      `SELECT nr_versao, dt_inicio_vigencia::text, dt_fim_vigencia::text, vl_teto_contratual::text
         FROM tb_contratos_consolidados
        WHERE cd_contrato = $1 AND cd_regional = $2
        ORDER BY nr_versao ASC`,
      [contractId, regional],
    );

    const invoices = await this.db.query<{
      tp_movimento: 'FATURA' | 'ESTORNO';
      vl_total_movimento: string;
      dt_emissao_nf: string;
    }>(
      `SELECT f.tp_movimento, f.vl_total_movimento::text, f.dt_emissao_nf
         FROM tb_faturas_sap f
         JOIN tb_contratos_mestre c ON c.cd_contrato = f.cd_contrato
        WHERE f.cd_contrato = $1 AND c.cd_regional = $2`,
      [contractId, regional],
    );

    const origin = await this.db.query<{ vl_saldo_calculado: string }>(
      `SELECT vl_saldo_calculado::text
         FROM tb_contratos_mestre
        WHERE cd_contrato = $1 AND cd_regional = $2`,
      [contractId, regional],
    );

    const fallback =
      versions.rows[versions.rows.length - 1]?.dt_inicio_vigencia ?? new Date().toISOString().slice(0, 10);
    const dataReferencia = competencia
      ? requireBusinessDate(competencia, 'competencia')
      : fallback.includes('/')
        ? requireBusinessDate(fallback, 'competencia')
        : fallback;

    const versao =
      this.calc.pickVersaoVigente(versions.rows, dataReferencia) ??
      this.calc.pickUltimaVersaoIniciada(versions.rows, dataReferencia);
    const teto = versao ? Number(versao.vl_teto_contratual) : 0;

    const consumido = this.calc.roundMoney(
      invoices.rows.reduce((acc, invoice) => {
        const emissao = parseBusinessDate(invoice.dt_emissao_nf);
        if (!emissao || emissao > dataReferencia) {
          return acc;
        }
        return acc + this.calc.impactoLiquido(invoice.tp_movimento, Number(invoice.vl_total_movimento));
      }, 0),
    );

    return {
      idContrato: contractId,
      dataReferencia,
      teto,
      consumido,
      saldo: this.calc.roundMoney(teto - consumido),
      saldoInicialOrigem: origin.rows[0] ? Number(origin.rows[0].vl_saldo_calculado) : null,
    };
  }

  async persist(snapshot: BalanceSnapshot): Promise<void> {
    await this.db.query(
      `INSERT INTO tb_saldos_contrato (cd_contrato, dt_referencia, vl_teto, vl_consumido, vl_saldo, dt_calculo)
       VALUES ($1, $2::date, $3, $4, $5, NOW())
       ON CONFLICT (cd_contrato, dt_referencia) DO UPDATE
         SET vl_teto = EXCLUDED.vl_teto,
             vl_consumido = EXCLUDED.vl_consumido,
             vl_saldo = EXCLUDED.vl_saldo,
             dt_calculo = NOW()`,
      [snapshot.idContrato, snapshot.dataReferencia, snapshot.teto, snapshot.consumido, snapshot.saldo],
    );
  }
}
