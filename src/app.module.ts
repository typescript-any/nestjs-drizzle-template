import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule, ConfigType } from '@nestjs/config';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TransformResponseInterceptor } from '@app/common/interceptors/transform-response.interceptor';
import appConfig from '@app/config/app.config';
import databaseConfig from '@app/config/database.config';
import storageConfig from '@app/config/storage.config';
import authConfig from '@app/config/auth.config';
import { validate } from '@app/config/env.validation';
import { DatabaseModule } from '@app/database';
import { StorageModule } from '@app/storage';
import { LoggingModule } from '@app/logging/logging.module';
import { RequestIdMiddleware } from '@app/common/middleware/request-id.middleware';
import { HealthModule } from '@app/health/health.module';
import { AuthModule } from '@app/modules/auth/auth.module';
import { UsersModule } from '@app/modules/users/users.module';
import { FilesModule } from '@app/modules/files/files.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, databaseConfig, storageConfig, authConfig],
      validate,
    }),
    ThrottlerModule.forRootAsync({
      inject: [appConfig.KEY],
      useFactory: (config: ConfigType<typeof appConfig>) => ({
        throttlers: [
          { ttl: config.throttle.ttlMs, limit: config.throttle.limit },
        ],
      }),
    }),
    LoggingModule,
    DatabaseModule,
    StorageModule,
    HealthModule,
    AuthModule,
    UsersModule,
    FilesModule,
  ],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: TransformResponseInterceptor },
    // Global rate limiting (IP-based). Override per-route with @Throttle, opt a
    // route out with @SkipThrottle.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes('{*path}');
  }
}
