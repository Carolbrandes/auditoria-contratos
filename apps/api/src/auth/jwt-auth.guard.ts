import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { loadEnv } from '../config/env';
import { AuthenticatedUser, UserRole } from '../common/types';
import { DatabaseService } from '../database/database.service';

type JwtPayload = {
  sub: string;
  email: string;
  name: string;
  role: UserRole;
  regional: string;
};

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly db: DatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>();
    const env = loadEnv();
    const token = this.extractBearer(request);

    if (token) {
      request.user = await this.userFromToken(token);
      return true;
    }

    // Bypass de desenvolvimento: só entra se NODE_ENV === 'development'
    // E AUTH_DEV_BYPASS === 'true'. Em produção o flag é ignorado (fail-closed).
    if (env.authDevBypass) {
      request.user = await this.devBypassUser(env.defaultUserRegional, env.defaultUserRole);
      return true;
    }

    throw new UnauthorizedException('Autenticação obrigatória');
  }

  private extractBearer(request: Request): string | null {
    const header = request.headers.authorization;
    if (!header) {
      return null;
    }
    const [scheme, value] = header.split(' ');
    if (scheme !== 'Bearer' || !value) {
      return null;
    }
    return value;
  }

  private async userFromToken(token: string): Promise<AuthenticatedUser> {
    const env = loadEnv();
    try {
      const payload = await this.jwt.verifyAsync<JwtPayload>(token, {
        secret: env.jwtSecret,
        issuer: env.jwtIssuer,
        audience: env.jwtAudience,
      });

      // Regional do token é revalidada no banco para impedir token adulterado
      // com regional de outro tenant.
      const result = await this.db.query<{
        id_usuario: string;
        email: string;
        nm_usuario: string;
        ds_papel: UserRole;
        cd_regional: string;
      }>(
        `SELECT id_usuario, email, nm_usuario, ds_papel, cd_regional
           FROM tb_usuarios
          WHERE id_usuario = $1`,
        [payload.sub],
      );

      const row = result.rows[0];
      if (!row) {
        throw new UnauthorizedException('Sessão inválida');
      }

      return {
        id: row.id_usuario,
        email: row.email,
        name: row.nm_usuario,
        role: row.ds_papel,
        regional: row.cd_regional,
      };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('Token inválido ou expirado');
    }
  }

  private async devBypassUser(regional: string, role: UserRole): Promise<AuthenticatedUser> {
    const result = await this.db.query<{
      id_usuario: string;
      email: string;
      nm_usuario: string;
      ds_papel: UserRole;
      cd_regional: string;
    }>(
      `SELECT id_usuario, email, nm_usuario, ds_papel, cd_regional
         FROM tb_usuarios
        WHERE cd_regional = $1 AND ds_papel = $2
        ORDER BY email
        LIMIT 1`,
      [regional, role],
    );

    const row = result.rows[0];
    if (!row) {
      throw new UnauthorizedException('Usuário padrão de desenvolvimento não encontrado');
    }

    return {
      id: row.id_usuario,
      email: row.email,
      name: row.nm_usuario,
      role: row.ds_papel,
      regional: row.cd_regional,
    };
  }
}
