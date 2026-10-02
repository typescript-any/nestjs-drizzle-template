import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { ZodValidationException } from 'nestjs-zod';
import type { ZodError } from 'zod';
import type {
  ApiErrorResponse,
  ValidationIssue,
} from '@app/common/dto/api-response';

/** Turns any thrown error into one consistent JSON error envelope. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    const status =
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const message = this.extractMessage(exception);
    const details = this.extractValidationIssues(exception);

    if (status >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    const body: ApiErrorResponse = {
      success: false,
      error: { statusCode: status, message, ...(details && { details }) },
    };

    response.status(status).json(body);
  }

  /** Flattens a Zod validation failure into per-field issues; null otherwise. */
  private extractValidationIssues(
    exception: unknown,
  ): ValidationIssue[] | null {
    if (!(exception instanceof ZodValidationException)) {
      return null;
    }
    const zodError = exception.getZodError() as ZodError;
    return zodError.issues.map((issue) => ({
      path: issue.path.join('.') || '(root)',
      message: issue.message,
    }));
  }

  /** Pulls a human-readable message (or validation array) out of any error. */
  private extractMessage(exception: unknown): string | string[] {
    if (!(exception instanceof HttpException)) {
      return 'Internal server error';
    }
    const res = exception.getResponse();
    if (typeof res === 'string') {
      return res;
    }
    const message = (res as { message?: unknown }).message;
    if (typeof message === 'string' || Array.isArray(message)) {
      return message as string | string[];
    }
    return exception.message;
  }
}
