import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const DATE_INPUT = /^(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})$/;

export class ListExceptionsDto {
  @IsOptional()
  @IsIn(['PENDENTE', 'APROVADA', 'REJEITADA'])
  status?: 'PENDENTE' | 'APROVADA' | 'REJEITADA';

  @IsOptional()
  @IsString()
  @MaxLength(40)
  tipo?: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  contrato?: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_INPUT, { message: 'competencia deve estar em YYYY-MM-DD ou DD/MM/YYYY' })
  competencia?: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_INPUT, { message: 'competenciaDe deve estar em YYYY-MM-DD ou DD/MM/YYYY' })
  competenciaDe?: string;

  @IsOptional()
  @IsString()
  @Matches(DATE_INPUT, { message: 'competenciaAte deve estar em YYYY-MM-DD ou DD/MM/YYYY' })
  competenciaAte?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  divergenciaMin?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  divergenciaMax?: number;

  @IsOptional()
  @IsIn(['competencia', 'divergencia'])
  ordenarPor?: 'competencia' | 'divergencia';

  @IsOptional()
  @IsIn(['asc', 'desc'])
  ordem?: 'asc' | 'desc';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize?: number = 10;
}
