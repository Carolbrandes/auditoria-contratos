import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import { maskForLog } from './mask';
import { InvalidBusinessDateError } from './dates';

@Catch()
export class SafeExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(SafeExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    const status =
      exception instanceof InvalidBusinessDateError
        ? HttpStatus.BAD_REQUEST
        : exception instanceof HttpException
          ? exception.getStatus()
          : HttpStatus.INTERNAL_SERVER_ERROR;

    const payload =
      exception instanceof InvalidBusinessDateError
        ? { statusCode: 400, message: 'Data inválida. Use YYYY-MM-DD ou DD/MM/YYYY.' }
        : exception instanceof HttpException
          ? exception.getResponse()
          : { message: 'Erro interno' };

    if (status >= 500) {
      this.logger.error(maskForLog({ status, payload }));
    }

    response.status(status).json(
      typeof payload === 'string' ? { statusCode: status, message: payload } : payload,
    );
  }
}
