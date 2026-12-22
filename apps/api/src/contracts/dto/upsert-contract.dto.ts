import { Type } from 'class-transformer';
import {
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const DATE_INPUT = /^(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})$/;
const CONTRACT_ID = /^[A-Za-z0-9][A-Za-z0-9-]{2,31}$/;

export class CreateContractDto {
  @IsString()
  @Matches(CONTRACT_ID, { message: 'idContrato inválido' })
  idContrato!: string;

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  objeto!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  fornecedor!: string;

  @IsString()
  @Matches(DATE_INPUT, { message: 'inicioVigencia deve estar em YYYY-MM-DD ou DD/MM/YYYY' })
  inicioVigencia!: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_INPUT, { message: 'fimVigencia deve estar em YYYY-MM-DD ou DD/MM/YYYY' })
  fimVigencia?: string | null;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  teto!: number;

  @IsIn(['VIGENTE', 'ENCERRADO', 'SUSPENSO'])
  status!: 'VIGENTE' | 'ENCERRADO' | 'SUSPENSO';
}

export class UpdateContractDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  objeto!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  fornecedor!: string;

  @IsString()
  @Matches(DATE_INPUT, { message: 'inicioVigencia deve estar em YYYY-MM-DD ou DD/MM/YYYY' })
  inicioVigencia!: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_INPUT, { message: 'fimVigencia deve estar em YYYY-MM-DD ou DD/MM/YYYY' })
  fimVigencia?: string | null;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  teto!: number;

  @IsIn(['VIGENTE', 'ENCERRADO', 'SUSPENSO'])
  status!: 'VIGENTE' | 'ENCERRADO' | 'SUSPENSO';
}
