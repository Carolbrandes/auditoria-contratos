import { IsIn } from 'class-validator';

export class ExtractionDecisionDto {
  @IsIn(['APROVAR', 'REJEITAR'])
  acao!: 'APROVAR' | 'REJEITAR';
}
