import { Controller, Get } from '@nestjs/common';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import { RawResponse } from '@app/common/decorators/raw-response.decorator';
import { DrizzleHealthIndicator } from './drizzle.health';

@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: DrizzleHealthIndicator,
  ) {}

  @Get()
  @HealthCheck()
  @RawResponse()
  check() {
    return this.health.check([() => this.db.isHealthy('database')]);
  }
}
