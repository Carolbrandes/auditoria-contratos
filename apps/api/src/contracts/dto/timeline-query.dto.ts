import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class TimelineQueryDto {
  /** Aceita ISO ou DD/MM/YYYY; a normalização ocorre no serviço. */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  @Matches(/^(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})$/, {
    message: 'competencia deve estar em YYYY-MM-DD ou DD/MM/YYYY',
  })
  competencia?: string;
}
