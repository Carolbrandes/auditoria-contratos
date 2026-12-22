import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { AuthenticatedUser } from '../common/types';
import { ConsolidationService } from '../consolidation/consolidation.service';
import { AiService } from '../ai/ai.service';
import { AskDto } from '../ai/dto/ask.dto';
import { buildDraftPrompt, buildGuardedPrompt } from '../ai/prompt-guard';
import { sanitizePlainText } from '../common/sanitize';
import { ParseContractIdPipe } from '../common/contract-id';
import { TimelineQueryDto } from './dto/timeline-query.dto';
import { ContractsService } from './contracts.service';
import { CreateContractDto, UpdateContractDto } from './dto/upsert-contract.dto';
import { BalanceService } from '../consolidation/balance.service';
import { ExtractionService } from '../extraction/extraction.service';
import { ExtractionDecisionDto } from '../extraction/extraction.dto';

@Controller('contracts')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('AUDITOR', 'SUPERVISOR')
export class ContractsController {
  constructor(
    private readonly consolidation: ConsolidationService,
    private readonly contracts: ContractsService,
    private readonly ai: AiService,
    private readonly balance: BalanceService,
    private readonly extraction: ExtractionService,
  ) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.consolidation.listContracts(user.regional);
  }

  @Post()
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateContractDto) {
    return this.contracts.create(user, dto);
  }

  @Get(':id/balance')
  async balanceSnapshot(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseContractIdPipe) id: string,
    @Query() query: TimelineQueryDto,
  ) {
    await this.consolidation.assertContractInRegional(id, user.regional);
    return this.balance.compute(id, user.regional, query.competencia);
  }

  @Get(':id/extractions')
  extractions(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseContractIdPipe) id: string) {
    return this.extraction.list(user, id);
  }

  @Post(':id/extract')
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  extract(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseContractIdPipe) id: string) {
    return this.extraction.extract(user, id);
  }

  @Post(':id/extractions/:extractionId/decision')
  decideExtraction(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseContractIdPipe) id: string,
    @Param('extractionId', ParseUUIDPipe) extractionId: string,
    @Body() dto: ExtractionDecisionDto,
  ) {
    return this.extraction.decide(user, id, extractionId, dto.acao);
  }

  @Get(':id/timeline')
  timeline(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseContractIdPipe) id: string,
    @Query() query: TimelineQueryDto,
  ) {
    return this.consolidation.getTimeline(id, user.regional, query.competencia);
  }

  @Get(':id/workspace/:exceptionId')
  workspace(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseContractIdPipe) id: string,
    @Param('exceptionId', ParseUUIDPipe) exceptionId: string,
  ) {
    return this.consolidation.getWorkspace(id, exceptionId, user.regional);
  }

  /**
   * Streaming SSE do rascunho. O GET do workspace já devolve o cálculo
   * na hora; este POST só alimenta o painel de IA, sem travar a UI.
   */
  @Post(':id/exceptions/:exceptionId/draft')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  async draft(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseContractIdPipe) id: string,
    @Param('exceptionId', ParseUUIDPipe) exceptionId: string,
    @Res() res: Response,
  ) {
    const workspace = await this.consolidation.getWorkspace(id, exceptionId, user.regional);
    const facts = JSON.stringify({
      contrato: id,
      regional: user.regional,
      calculo: workspace.calculo,
      divergencia: workspace.calculo.divergencia,
      sla: workspace.calculo.sla,
    });
    const clause = workspace.clausulasVerbatim.map((item) => item.texto).join('\n');
    const prompt = buildDraftPrompt({
      contractId: id,
      regional: user.regional,
      financialFacts: facts,
      clause,
    });
    await this.writeSse(res, prompt);
  }

  @Get(':id')
  getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseContractIdPipe) id: string,
  ) {
    return this.contracts.getById(user, id);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseContractIdPipe) id: string,
    @Body() dto: UpdateContractDto,
  ) {
    return this.contracts.update(user, id, dto);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseContractIdPipe) id: string,
  ) {
    return this.contracts.remove(user, id);
  }

  @Post(':id/ask')
  @Throttle({ default: { limit: 8, ttl: 60000 } })
  async ask(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseContractIdPipe) id: string,
    @Body() dto: AskDto,
    @Res() res: Response,
  ) {
    await this.consolidation.assertContractInRegional(id, user.regional);
    const timeline = await this.consolidation.getTimeline(id, user.regional);
    const ged = await this.consolidation.getUntrustedGedCorpus(id, user.regional);
    const facts = JSON.stringify({
      contrato: id,
      regional: user.regional,
      versaoAtiva: timeline.versaoAtiva,
      competencia: timeline.dataCompetencia,
    });
    const prompt = buildGuardedPrompt({
      contractId: id,
      regional: user.regional,
      question: dto.pergunta,
      untrustedGed: ged,
      financialFacts: facts,
    });
    await this.writeSse(res, prompt);
  }

  private async writeSse(res: Response, prompt: ReturnType<typeof buildGuardedPrompt>) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    res.write(`event: meta\ndata: ${JSON.stringify({ injectionSuspected: prompt.injectionSuspected })}\n\n`);
    this.flush(res);

    try {
      for await (const token of this.ai.streamCompletion(prompt)) {
        res.write(`event: token\ndata: ${JSON.stringify({ text: sanitizePlainText(token) })}\n\n`);
        this.flush(res);
      }
      res.write(`event: done\ndata: ${JSON.stringify({ ok: true })}\n\n`);
    } catch {
      res.write(`event: error\ndata: ${JSON.stringify({ message: 'Falha ao gerar resposta' })}\n\n`);
    } finally {
      res.end();
    }
  }

  private flush(res: Response): void {
    const flushable = res as Response & { flush?: () => void };
    flushable.flush?.();
  }
}
