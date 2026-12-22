import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ConsolidationService } from '../consolidation/consolidation.service';
import { CalculationService } from '../consolidation/calculation.service';
import { BalanceService } from '../consolidation/balance.service';
import { AiService } from '../ai/ai.service';
import { ContractsController } from './contracts.controller';
import { ContractsService } from './contracts.service';
import { AuditService } from '../audit/audit.service';
import { ExtractionService } from '../extraction/extraction.service';

@Module({
  imports: [AuthModule],
  controllers: [ContractsController],
  providers: [
    ConsolidationService,
    CalculationService,
    BalanceService,
    AiService,
    ContractsService,
    AuditService,
    ExtractionService,
  ],
})
export class ContractsModule {}
