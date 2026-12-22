import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../auth/current-user.decorator';
import { AuthenticatedUser } from '../common/types';
import { ExceptionsService } from './exceptions.service';
import { ListExceptionsDto } from './dto/list-exceptions.dto';
import { DecisionDto } from './dto/decision.dto';

@Controller('exceptions')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('AUDITOR', 'SUPERVISOR')
export class ExceptionsController {
  constructor(private readonly exceptions: ExceptionsService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: ListExceptionsDto) {
    return this.exceptions.list(user, query);
  }

  /** Tipos distintos da regional do token, para o select da fila. */
  @Get('tipos')
  tipos(@CurrentUser() user: AuthenticatedUser) {
    return this.exceptions.listTipos(user);
  }

  @Get(':id')
  getById(@CurrentUser() user: AuthenticatedUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.exceptions.getById(user, id);
  }

  @Post(':id/decision')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  decide(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DecisionDto,
  ) {
    return this.exceptions.decide(user, id, dto);
  }
}
