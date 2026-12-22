import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, tap } from 'rxjs';
import { Request } from 'express';
import { maskForLog } from './mask';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest<Request>();
    const started = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          this.logger.log(
            maskForLog({
              method: request.method,
              path: request.path,
              ms: Date.now() - started,
            }),
          );
        },
        error: () => {
          this.logger.warn(
            maskForLog({
              method: request.method,
              path: request.path,
              ms: Date.now() - started,
            }),
          );
        },
      }),
    );
  }
}
