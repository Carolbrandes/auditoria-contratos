import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { config as loadDotenv } from 'dotenv';
import { AppModule } from './app.module';
import { ENV_FILE_CANDIDATES, loadEnv } from './config/env';
import { SafeExceptionFilter } from './common/http-exception.filter';

for (const file of ENV_FILE_CANDIDATES) {
  loadDotenv({ path: file });
}

async function bootstrap() {
  const env = loadEnv();

  if (process.env.AUTH_DEV_BYPASS === 'true' && env.nodeEnv !== 'development') {
    // Fail-closed: o processo sobe, mas o bypass permanece desligado.
    // Só a string exata true é considerada; NODE_ENV já foi validado no boot.
    console.warn('AUTH_DEV_BYPASS ignorado porque NODE_ENV !== development');
  }

  const app = await NestFactory.create(AppModule, { logger: ['error', 'warn', 'log'] });

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
      frameguard: { action: 'deny' },
    }),
  );

  app.enableCors({
    origin: env.allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      // Conversão implícita aceitaria "1abc" como número. Cada DTO declara @Type quando precisa.
    }),
  );
  app.useGlobalFilters(new SafeExceptionFilter());

  await app.listen(env.apiPort, '0.0.0.0');
}

bootstrap();
