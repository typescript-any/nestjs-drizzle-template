import { Controller, Get, VERSION_NEUTRAL } from '@nestjs/common';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import { RawResponse } from '@app/common/decorators/raw-response.decorator';
import { Public } from '@app/common/decorators/public.decorator';
import { DrizzleHealthIndicator } from './drizzle.health';

@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly db: DrizzleHealthIndicator,
  ) {}

  @Get()
  @Public()
  @HealthCheck()
  @RawResponse()
  check() {
    return this.health.check([() => this.db.isHealthy('database')]);
  }
}
