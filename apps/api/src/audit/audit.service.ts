import { createHmac, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { DatabaseService, SqlQuery } from '../database/database.service';
import { loadEnv } from '../config/env';
import { AuthenticatedUser } from '../common/types';

type AuditInput = {
  actor: AuthenticatedUser;
  action: string;
  resource: string;
  resourceId: string;
  before: unknown;
  after: unknown;
  reason: string | null;
};

@Injectable()
export class AuditService {
  constructor(private readonly db: DatabaseService) {}

  /**
   * Trilha imutável: só INSERT. HMAC cobre ator, regional, ação e payload
   * para detectar adulteração posterior.
   */
  async append(input: AuditInput, query: SqlQuery = this.db.query.bind(this.db)): Promise<void> {
    const env = loadEnv();
    const eventId = randomUUID();
    const timestamp = new Date().toISOString();
    const payload = JSON.stringify({
      eventId,
      actor: input.actor.id,
      regional: input.actor.regional,
      action: input.action,
      resource: input.resource,
      resourceId: input.resourceId,
      before: input.before,
      after: input.after,
      reason: input.reason,
      timestamp,
    });
    const signature = createHmac('sha256', env.auditLogHmacKey).update(payload).digest('hex');

    await query(
      `INSERT INTO tb_audit_trail
         (id_evento, id_ator, cd_regional, ds_acao, ds_recurso, id_recurso,
          js_antes, js_depois, ds_motivo, hmac_assinatura, dt_evento)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9, $10, $11::timestamptz)`,
      [
        eventId,
        input.actor.id,
        input.actor.regional,
        input.action,
        input.resource,
        input.resourceId,
        JSON.stringify(input.before ?? null),
        JSON.stringify(input.after ?? null),
        input.reason,
        signature,
        timestamp,
      ],
    );
  }
}
