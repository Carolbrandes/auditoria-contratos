import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { DatabaseService } from '../database/database.service';
import { loadEnv } from '../config/env';
import { AuthenticatedUser, UserRole } from '../common/types';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly jwt: JwtService,
  ) {}

  async login(dto: LoginDto): Promise<{ accessToken: string; user: Omit<AuthenticatedUser, never> }> {
    const result = await this.db.query<{
      id_usuario: string;
      email: string;
      senha_hash: string;
      nm_usuario: string;
      ds_papel: UserRole;
      cd_regional: string;
    }>(
      `SELECT id_usuario, email, senha_hash, nm_usuario, ds_papel, cd_regional
         FROM tb_usuarios
        WHERE email = $1`,
      [dto.email.toLowerCase()],
    );

    const row = result.rows[0];
    const dummyHash = '$2b$10$TPNKbbqZyvJPiShXnfBAuu3ifoJMSQK5VEqCb7LH.l.K9AIOmEoYe';
    const hash = row?.senha_hash ?? dummyHash;
    const matches = await bcrypt.compare(dto.password, hash);

    if (!row || !matches) {
      throw new UnauthorizedException('Credenciais inválidas');
    }

    const user: AuthenticatedUser = {
      id: row.id_usuario,
      email: row.email,
      name: row.nm_usuario,
      role: row.ds_papel,
      regional: row.cd_regional,
    };

    const env = loadEnv();
    const accessToken = await this.jwt.signAsync(
      {
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        regional: user.regional,
      },
      {
        secret: env.jwtSecret,
        issuer: env.jwtIssuer,
        audience: env.jwtAudience,
        expiresIn: '8h',
      },
    );

    return { accessToken, user };
  }
}
