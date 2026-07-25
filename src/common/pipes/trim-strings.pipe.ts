import { Injectable, PipeTransform } from '@nestjs/common';

/**
 * Example pipe: trims whitespace from all string values in the payload.
 * Apply where useful: `@Body(TrimStringsPipe) dto: CreateUserDto`.
 */
@Injectable()
export class TrimStringsPipe implements PipeTransform {
  transform(value: unknown): unknown {
    if (typeof value === 'string') {
      return value.trim();
    }
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const result: Record<string, unknown> = {};
      for (const [key, val] of Object.entries(value)) {
        result[key] = typeof val === 'string' ? val.trim() : val;
      }
      return result;
    }
    return value;
  }
}
