import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import { ConfigType } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import appConfig from '@app/config/app.config';
import { AllExceptionsFilter } from '@app/common/filters/all-exceptions.filter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  const logger = app.get(Logger);
  app.useLogger(logger);

  const config = app.get<ConfigType<typeof appConfig>>(appConfig.KEY);

  app.use(helmet());
  app.getHttpAdapter().getInstance().disable('x-powered-by');

  app.setGlobalPrefix(config.globalPrefix);
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableShutdownHooks();

  if (config.env !== 'production') {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('NestJS Drizzle Monolith')
      .setDescription('Modular monolith template API')
      .setVersion('1.0')
      .build();
    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));
  }

  await app.listen(config.port);

  if (config.env === 'production') {
    logger.log(
      `Application listening on port ${config.port} (prefix /${config.globalPrefix})`,
      'Bootstrap',
    );
  } else {
    const url = `http://localhost:${config.port}`;
    logger.log(`Application running on ${url}/${config.globalPrefix}`, 'Bootstrap');
    logger.log(`Swagger docs at ${url}/docs`, 'Bootstrap');
  }
}

void bootstrap();
