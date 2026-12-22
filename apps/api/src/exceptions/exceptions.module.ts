import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AuditService } from '../audit/audit.service';
import { ExceptionsController } from './exceptions.controller';
import { ExceptionsService } from './exceptions.service';

@Module({
  imports: [AuthModule],
  controllers: [ExceptionsController],
  providers: [ExceptionsService, AuditService],
})
export class ExceptionsModule {}
