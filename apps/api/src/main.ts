import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { loadEnv } from './config/env.config';
import { GlobalExceptionFilter } from './common/http-exception.filter';
import { logSecurityEvent } from './common/logger';

async function bootstrap() {
  const env = loadEnv();
  const app = await NestFactory.create(AppModule, {
    logger: env.NODE_ENV === 'production' ? ['error', 'warn'] : ['error', 'warn', 'log'],
  });

  app.setGlobalPrefix(env.API_PREFIX);
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.use(cookieParser());

  // Strict security headers (HSTS, CSP, no sniff, frame denial, referrer policy)
  app.use(
    helmet({
      hsts: env.NODE_ENV === 'production' ? { maxAge: 31536000, includeSubDomains: true, preload: true } : false,
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    })
  );

  // Exact CORS origins allowlist only (never "*")
  const allowedOrigins = env.CORS_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'Idempotency-Key'],
  });

  // OpenAPI disabled in production
  if (env.ENABLE_OPENAPI && env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder()
      .setTitle('Zevora API')
      .setDescription('Security-first gift hamper API (local dev only)')
      .setVersion('1.0')
      .build();
    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup(`${env.API_PREFIX}/docs`, app, document);
  }

  app.enableShutdownHooks();
  await app.listen(env.PORT, '127.0.0.1');
  logSecurityEvent('info', 'api_started', {
    region: env.APP_REGION,
    port: env.PORT,
    nodeEnv: env.NODE_ENV,
  });
}

void bootstrap();
