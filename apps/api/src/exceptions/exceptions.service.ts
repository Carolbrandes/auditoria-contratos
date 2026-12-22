import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser } from '../common/types';
import { ListExceptionsDto } from './dto/list-exceptions.dto';
import { DecisionDto } from './dto/decision.dto';
import { requireBusinessDate } from '../common/dates';
import { containsDangerousMarkup, sanitizeDecisionComment } from '../common/sanitize';

@Injectable()
export class ExceptionsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async list(user: AuthenticatedUser, filters: ListExceptionsDto) {
    const page = filters.page ?? 1;
    const pageSize = filters.pageSize ?? 10;
    const offset = (page - 1) * pageSize;

    // Regional SEMPRE vem do usuário autenticado. Qualquer regional
    // eventualmente enviada pelo cliente é descartada pelo ValidationPipe
    // (forbidNonWhitelisted) e não entra nesta query.
    const params: unknown[] = [user.regional];
    const where: string[] = ['e.cd_regional = $1'];

    if (filters.status) {
      params.push(filters.status);
      where.push(`e.st_excecao = $${params.length}`);
    }
    if (filters.tipo) {
      params.push(filters.tipo);
      where.push(`e.tp_excecao = $${params.length}`);
    }
    if (filters.contrato) {
      params.push(filters.contrato.trim().toUpperCase());
      where.push(`e.id_contrato = $${params.length}`);
    }
    if (filters.competencia) {
      params.push(requireBusinessDate(filters.competencia, 'competencia'));
      where.push(`e.dt_competencia = $${params.length}::date`);
    }
    if (filters.competenciaDe) {
      params.push(requireBusinessDate(filters.competenciaDe, 'competenciaDe'));
      where.push(`e.dt_competencia >= $${params.length}::date`);
    }
    if (filters.competenciaAte) {
      params.push(requireBusinessDate(filters.competenciaAte, 'competenciaAte'));
      where.push(`e.dt_competencia <= $${params.length}::date`);
    }
    if (filters.divergenciaMin !== undefined && filters.divergenciaMax !== undefined) {
      if (filters.divergenciaMin > filters.divergenciaMax) {
        throw new BadRequestException('divergenciaMin não pode ser maior que divergenciaMax');
      }
    }
    if (filters.divergenciaMin !== undefined) {
      params.push(filters.divergenciaMin);
      where.push(`e.vl_divergencia >= $${params.length}`);
    }
    if (filters.divergenciaMax !== undefined) {
      params.push(filters.divergenciaMax);
      where.push(`e.vl_divergencia <= $${params.length}`);
    }

    const whereSql = where.join(' AND ');

    const count = await this.db.query<{ total: string }>(
      `SELECT COUNT(*)::text AS total
         FROM tb_excecoes_auditoria e
        WHERE ${whereSql}`,
      params,
    );

    params.push(pageSize, offset);
    // Coluna e direção vêm de enum fechado no DTO. Nunca interpolar texto livre no ORDER BY.
    const sortColumn = filters.ordenarPor === 'divergencia' ? 'e.vl_divergencia' : 'e.dt_competencia';
    const sortDir = filters.ordem === 'asc' ? 'ASC' : 'DESC';
    const rows = await this.db.query(
      `SELECT e.id_excecao, e.id_contrato, e.id_fatura, e.id_medicao, e.tp_excecao,
              e.ds_resumo, e.vl_calculado::float, e.vl_faturado_liquido::float,
              e.vl_divergencia::float, e.dt_competencia::text, e.st_excecao,
              c.nm_fornecedor, c.ds_objeto
         FROM tb_excecoes_auditoria e
         JOIN LATERAL (
           SELECT nm_fornecedor, ds_objeto
             FROM tb_contratos_consolidados
            WHERE cd_contrato = e.id_contrato
              AND cd_regional = e.cd_regional
            ORDER BY nr_versao DESC
            LIMIT 1
         ) c ON TRUE
        WHERE ${whereSql}
        ORDER BY ${sortColumn} ${sortDir}, e.id_excecao
        LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );

    const total = Number(count.rows[0]?.total ?? 0);
    return {
      page,
      pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      items: rows.rows,
    };
  }

  async listTipos(user: AuthenticatedUser): Promise<string[]> {
    const result = await this.db.query<{ tp_excecao: string }>(
      `SELECT DISTINCT tp_excecao
         FROM tb_excecoes_auditoria
        WHERE cd_regional = $1
        ORDER BY tp_excecao ASC`,
      [user.regional],
    );
    return result.rows.map((row) => row.tp_excecao);
  }

  async getById(user: AuthenticatedUser, exceptionId: string) {
    const result = await this.db.query<{ cd_regional: string }>(
      `SELECT e.id_excecao, e.id_contrato, e.id_fatura, e.id_medicao, e.tp_excecao,
              e.ds_resumo, e.vl_calculado::float, e.vl_faturado_liquido::float,
              e.vl_divergencia::float, e.dt_competencia::text, e.st_excecao, e.cd_regional
         FROM tb_excecoes_auditoria e
        WHERE e.id_excecao = $1`,
      [exceptionId],
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException('Exceção não encontrada');
    }
    if (row.cd_regional !== user.regional) {
      throw new ForbiddenException('Acesso negado à regional da exceção');
    }
    return row;
  }

  async decide(user: AuthenticatedUser, exceptionId: string, dto: DecisionDto) {
    if (dto.acao === 'REJEITAR') {
      if (!dto.categoriaMotivo || !dto.comentario || dto.comentario.trim().length < 12) {
        throw new BadRequestException(
          'Rejeição exige categoria de motivo e comentário com pelo menos 12 caracteres',
        );
      }
    }

    const rawComment =
      dto.acao === 'REJEITAR' ? dto.comentario?.trim() ?? '' : dto.comentarioAprovacao?.trim() ?? '';
    // Markup no comentário é recusado antes de gravar decisão ou trilha HMAC.
    if (rawComment && containsDangerousMarkup(rawComment)) {
      throw new BadRequestException('Comentário não pode conter HTML ou script');
    }

    const current = await this.db.query<{
      id_excecao: string;
      st_excecao: string;
      cd_regional: string;
      id_contrato: string;
    }>(
      `SELECT id_excecao, st_excecao, cd_regional, id_contrato
         FROM tb_excecoes_auditoria
        WHERE id_excecao = $1`,
      [exceptionId],
    );

    const before = current.rows[0];
    if (!before) {
      throw new NotFoundException('Exceção não encontrada');
    }
    if (before.cd_regional !== user.regional) {
      throw new ForbiddenException('Acesso negado à regional da exceção');
    }
    if (before.st_excecao !== 'PENDENTE') {
      throw new BadRequestException('Exceção já decidida');
    }

    const nextStatus = dto.acao === 'APROVAR' ? 'APROVADA' : 'REJEITADA';
    const comentario = rawComment ? sanitizeDecisionComment(rawComment) : null;

    // Status, decisão e trilha HMAC entram juntos. Duas chamadas paralelas:
    // só a primeira encontra PENDENTE; a outra faz ROLLBACK.
    await this.db.withTransaction(async (query) => {
      const updated = await query<{ id_excecao: string }>(
        `UPDATE tb_excecoes_auditoria
            SET st_excecao = $1
          WHERE id_excecao = $2 AND cd_regional = $3 AND st_excecao = 'PENDENTE'
          RETURNING id_excecao`,
        [nextStatus, exceptionId, user.regional],
      );
      if (!updated.rows[0]) {
        throw new BadRequestException('Exceção já decidida');
      }

      await query(
        `INSERT INTO tb_decisoes_humanas
           (id_excecao, ds_acao, ds_categoria_motivo, ds_comentario, id_ator, nm_ator, cd_regional)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          exceptionId,
          dto.acao,
          dto.categoriaMotivo ?? null,
          comentario,
          user.id,
          user.name,
          user.regional,
        ],
      );

      const after = { ...before, st_excecao: nextStatus };
      await this.audit.append(
        {
          actor: user,
          action: dto.acao,
          resource: 'excecao',
          resourceId: exceptionId,
          before,
          after,
          reason:
            dto.acao === 'REJEITAR'
              ? `${dto.categoriaMotivo}: ${comentario}`
              : comentario,
        },
        query,
      );
    });

    return { id: exceptionId, status: nextStatus };
  }
}
