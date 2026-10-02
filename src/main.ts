import { NestFactory } from '@nestjs/core';
import { VersioningType } from '@nestjs/common';
import helmet from 'helmet';
import { ConfigType } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { ZodValidationPipe, cleanupOpenApiDoc } from 'nestjs-zod';
import { AppModule } from './app.module';
import appConfig from '@app/config/app.config';
import { AllExceptionsFilter } from '@app/common/filters/all-exceptions.filter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  const logger = app.get(Logger);
  app.useLogger(logger);

  const config = app.get<ConfigType<typeof appConfig>>(appConfig.KEY);

  app.use(helmet());
  app.enableCors(config.cors);
  app.getHttpAdapter().getInstance().disable('x-powered-by');

  app.setGlobalPrefix(config.globalPrefix);
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  // Single source of validation: every DTO is a Zod schema (see createZodDto).
  app.useGlobalPipes(new ZodValidationPipe());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  if (config.swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('NestJS Drizzle Monolith')
      .setDescription('Modular monolith template API')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    const document = cleanupOpenApiDoc(
      SwaggerModule.createDocument(app, swaggerConfig),
    );
    SwaggerModule.setup('docs', app, document);
  }

  await app.listen(config.port);

  const url = `http://localhost:${config.port}`;
  logger.log(
    `Application listening on port ${config.port} (prefix /${config.globalPrefix})`,
    'Bootstrap',
  );
  if (config.swaggerEnabled) {
    logger.log(`Swagger docs at ${url}/docs`, 'Bootstrap');
  }
}

void bootstrap();
