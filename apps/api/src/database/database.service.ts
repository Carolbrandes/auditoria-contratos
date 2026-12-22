import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { loadEnv } from '../config/env';

export type SqlQuery = <T extends QueryResultRow>(
  text: string,
  params?: ReadonlyArray<unknown>,
) => Promise<QueryResult<T>>;

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly pool: Pool;

  constructor() {
    const env = loadEnv();
    this.pool = new Pool({
      connectionString: env.databaseUrl,
      ssl: env.dbSsl ? { rejectUnauthorized: true } : false,
      max: 10,
    });
  }

  /**
   * Único ponto de acesso SQL. Sempre parametrizado ($1, $2, ...).
   * Concatenação de string em SQL é proibida neste BFF.
   */
  async query<T extends QueryResultRow>(
    text: string,
    params: ReadonlyArray<unknown> = [],
  ): Promise<QueryResult<T>> {
    return this.pool.query<T>(text, [...params]);
  }

  /**
   * Agrupa UPDATE + INSERT + trilha no mesmo COMMIT.
   * Se qualquer passo falhar, o status da exceção não fica decidido pela metade.
   */
  async withTransaction<T>(work: (query: SqlQuery) => Promise<T>): Promise<T> {
    const client: PoolClient = await this.pool.connect();
    const query: SqlQuery = (text, params = []) => client.query(text, [...params]);

    try {
      await client.query('BEGIN');
      const result = await work(query);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // O erro original da operação importa mais do que falha no ROLLBACK.
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
