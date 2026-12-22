import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService, SqlQuery } from '../database/database.service';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../common/types';
import { requireBusinessDate } from '../common/dates';
import { containsDangerousMarkup } from '../common/sanitize';
import { assertContractId } from '../common/contract-id';
import { CreateContractDto, UpdateContractDto } from './dto/upsert-contract.dto';

type ContractRow = {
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

@Injectable()
export class ContractsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async getById(user: AuthenticatedUser, contractId: string) {
    const row = await this.latestVersion(contractId);
    this.assertVisible(row, user.regional);
    return row;
  }

  async create(user: AuthenticatedUser, dto: CreateContractDto) {
    const id = assertContractId(dto.idContrato);
    const payload = this.normalize(dto);

    const existing = await this.db.query<{ cd_regional: string }>(
      `SELECT cd_regional FROM tb_contratos_consolidados WHERE cd_contrato = $1
       UNION
       SELECT cd_regional FROM tb_contratos_mestre WHERE cd_contrato = $1
       LIMIT 1`,
      [id],
    );
    if (existing.rows[0]) {
      throw new ConflictException('Já existe contrato com este código');
    }

    // Regional nunca vem do formulário: o contrato nasce na regional do token.
    // A origem permanece imutável. O cadastro do cockpit grava só na camada consolidada.
    return this.db.withTransaction(async (query) => {
      await query(
        `INSERT INTO tb_contratos_consolidados
           (cd_contrato, nr_versao, cd_regional, cd_categoria, ds_objeto, nm_fornecedor,
            dt_inicio_vigencia, dt_fim_vigencia, vl_teto_contratual, st_contrato, fl_origem)
         VALUES ($1, 1, $2, 'CADASTRO_LOCAL', $3, $4, $5::date, $6::date, $7, $8, FALSE)`,
        [
          id,
          user.regional,
          payload.objeto,
          payload.fornecedor,
          payload.inicio,
          payload.fim,
          payload.teto,
          payload.status,
        ],
      );

      const created = await this.latestVersion(id, query);
      await this.audit.append(
        {
          actor: user,
          action: 'CRIAR',
          resource: 'contrato',
          resourceId: id,
          before: null,
          after: created,
          reason: 'Cadastro de contrato',
        },
        query,
      );
      return created;
    });
  }

  async update(user: AuthenticatedUser, contractId: string, dto: UpdateContractDto) {
    const current = await this.latestVersion(contractId);
    this.assertVisible(current, user.regional);
    const payload = this.normalize(dto);

    return this.db.withTransaction(async (query) => {
      const updatedRow = await query<{ cd_contrato: string }>(
        `UPDATE tb_contratos_consolidados
            SET ds_objeto = $1,
                nm_fornecedor = $2,
                dt_inicio_vigencia = $3::date,
                dt_fim_vigencia = $4::date,
                vl_teto_contratual = $5,
                st_contrato = $6
          WHERE cd_contrato = $7
            AND nr_versao = $8
            AND cd_regional = $9
          RETURNING cd_contrato`,
        [
          payload.objeto,
          payload.fornecedor,
          payload.inicio,
          payload.fim,
          payload.teto,
          payload.status,
          contractId,
          current.nr_versao,
          user.regional,
        ],
      );
      if (!updatedRow.rows[0]) {
        throw new NotFoundException('Contrato não encontrado');
      }

      const updated = await this.latestVersion(contractId, query);
      await this.audit.append(
        {
          actor: user,
          action: 'ALTERAR',
          resource: 'contrato',
          resourceId: contractId,
          before: current,
          after: updated,
          reason: 'Alteração de contrato',
        },
        query,
      );
      return updated;
    });
  }

  async remove(user: AuthenticatedUser, contractId: string) {
    const current = await this.latestVersion(contractId);
    this.assertVisible(current, user.regional);

    const origin = await this.db.query<{ cd_contrato: string }>(
      `SELECT cd_contrato FROM tb_contratos_mestre WHERE cd_contrato = $1 LIMIT 1`,
      [contractId],
    );
    if (origin.rows[0]) {
      throw new ConflictException('Contrato da origem não pode ser excluído');
    }

    // Contrato com medição, fatura, LPU, anexo ou exceção não some:
    // apagar isso quebraria o cálculo e a fila de auditoria.
    const related = await this.db.query<{ total: string }>(
      `SELECT (
          (SELECT COUNT(*) FROM tb_itens_lpu_origem WHERE cd_contrato = $1) +
          (SELECT COUNT(*) FROM tb_medicoes_campo WHERE cd_contrato = $1) +
          (SELECT COUNT(*) FROM tb_faturas_sap WHERE cd_contrato = $1) +
          (SELECT COUNT(*) FROM tb_anexos_ged WHERE cd_contrato = $1) +
          (SELECT COUNT(*) FROM tb_excecoes_auditoria WHERE id_contrato = $1)
        )::text AS total`,
      [contractId],
    );
    if (Number(related.rows[0]?.total ?? 0) > 0) {
      throw new ConflictException(
        'Contrato com LPU, medição, fatura, anexo ou exceção não pode ser excluído',
      );
    }

    return this.db.withTransaction(async (query) => {
      const deleted = await query<{ cd_contrato: string }>(
        `DELETE FROM tb_contratos_consolidados
          WHERE cd_contrato = $1 AND cd_regional = $2 AND fl_origem = FALSE
          RETURNING cd_contrato`,
        [contractId, user.regional],
      );
      if (!deleted.rows[0]) {
        throw new ConflictException('Contrato da origem não pode ser excluído');
      }

      await this.audit.append(
        {
          actor: user,
          action: 'EXCLUIR',
          resource: 'contrato',
          resourceId: contractId,
          before: current,
          after: null,
          reason: 'Exclusão de contrato',
        },
        query,
      );

      return { id: contractId, deleted: true };
    });
  }

  private async latestVersion(
    contractId: string,
    query: SqlQuery = this.db.query.bind(this.db),
  ): Promise<ContractRow> {
    const result = await query<ContractRow>(
      `SELECT cd_contrato AS id_contrato, nr_versao, cd_regional, ds_objeto, nm_fornecedor,
              dt_inicio_vigencia::text, dt_fim_vigencia::text,
              vl_teto_contratual::text, st_contrato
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
    return row;
  }

  private assertVisible(row: ContractRow, regional: string): void {
    if (row.cd_regional !== regional) {
      throw new ForbiddenException('Acesso negado à regional do contrato');
    }
  }

  private normalize(dto: CreateContractDto | UpdateContractDto) {
    const objeto = dto.objeto.trim();
    const fornecedor = dto.fornecedor.trim();
    if (containsDangerousMarkup(objeto) || containsDangerousMarkup(fornecedor)) {
      throw new BadRequestException('Objeto e fornecedor não podem conter HTML ou script');
    }

    const inicio = requireBusinessDate(dto.inicioVigencia, 'inicioVigencia');
    const fim = dto.fimVigencia ? requireBusinessDate(dto.fimVigencia, 'fimVigencia') : null;
    if (fim && fim < inicio) {
      throw new BadRequestException('Fim da vigência não pode ser anterior ao início');
    }

    // O React renderiza estes campos como texto. Recusar markup basta;
    // gravar entidade HTML deixaria o nome feio na lista.
    return {
      objeto,
      fornecedor,
      inicio,
      fim,
      teto: dto.teto,
      status: dto.status,
    };
  }
}
