import { IsIn, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { REJECTION_CATEGORIES } from '../../common/types';

export class DecisionDto {
  @IsIn(['APROVAR', 'REJEITAR'])
  acao!: 'APROVAR' | 'REJEITAR';

  /**
   * Rejeição exige categoria + comentário. Sem isso o alerta não pode
   * ser fechado — evita descarte silencioso de divergência financeira.
   */
  @ValidateIf((dto: DecisionDto) => dto.acao === 'REJEITAR')
  @IsIn([...REJECTION_CATEGORIES])
  categoriaMotivo?: (typeof REJECTION_CATEGORIES)[number];

  @ValidateIf((dto: DecisionDto) => dto.acao === 'REJEITAR')
  @IsString()
  @MinLength(12)
  @MaxLength(2000)
  comentario?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comentarioAprovacao?: string;
}
