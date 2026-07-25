import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import type { Params } from 'nestjs-pino';

/** Builds the pino config from environment/config. */
function loggerFactory(config: ConfigService): Params {
  const isDev = config.get<string>('app.env') === 'development';
  return {
    pinoHttp: {
      level: config.get<string>('LOG_LEVEL') ?? 'info',
      transport: isDev
        ? {
            target: 'pino-pretty',
            options: { singleLine: true, ignore: 'pid,hostname' },
          }
        : undefined,
      // Trim serializers so response/request headers don't flood each log line.
      serializers: {
        req: (req: { id: string; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          url: req.url,
        }),
        res: (res: { statusCode: number }) => ({
          statusCode: res.statusCode,
        }),
      },
    },
  };
}

const pinoLogger = LoggerModule.forRootAsync({
  inject: [ConfigService],
  useFactory: loggerFactory,
});

/**
 * Owns HTTP request logging (pino). Keeps the config out of AppModule.
 *
 * Re-exports the pino module so the `Logger` provider (and `app.get(Logger)`
 * in main.ts) is available app-wide — nestjs-pino's module is not global.
 */
@Module({
  imports: [pinoLogger],
  exports: [pinoLogger],
})
export class LoggingModule {}
