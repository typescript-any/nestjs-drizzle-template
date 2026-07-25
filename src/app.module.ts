import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { TransformResponseInterceptor } from '@app/common/interceptors/transform-response.interceptor';
import appConfig from '@app/config/app.config';
import databaseConfig from '@app/config/database.config';
import { validate } from '@app/config/env.validation';
import { DatabaseModule } from '@app/database';
import { LoggingModule } from '@app/logging/logging.module';
import { RequestIdMiddleware } from '@app/common/middleware/request-id.middleware';
import { HealthModule } from '@app/health/health.module';
import { UsersModule } from '@app/modules/users/users.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, databaseConfig],
      validate,
    }),
    LoggingModule,
    DatabaseModule,
    HealthModule,
    UsersModule,
  ],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: TransformResponseInterceptor },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
  }
}
