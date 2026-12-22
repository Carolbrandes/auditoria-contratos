import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ENV_FILE_CANDIDATES, loadEnv } from './config/env';
import { DatabaseModule } from './database/database.module';
import { AuthModule } from './auth/auth.module';
import { ExceptionsModule } from './exceptions/exceptions.module';
import { ContractsModule } from './contracts/contracts.module';
import { HealthController } from './health/health.controller';
import { LoggingInterceptor } from './common/logging.interceptor';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ENV_FILE_CANDIDATES,
    }),
    ThrottlerModule.forRootAsync({
      useFactory: () => {
        const env = loadEnv();
        return [
          {
            ttl: env.rateLimitTtlMs,
            limit: env.rateLimitMaxRequests,
          },
        ];
      },
    }),
    DatabaseModule,
    AuthModule,
    ExceptionsModule,
    ContractsModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
  ],
})
export class AppModule {}
