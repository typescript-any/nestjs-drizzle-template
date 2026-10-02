import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

/**
 * Public API contract for creating a user. Deliberately decoupled from the DB
 * schema: the Zod schema IS the contract, and `createZodDto` turns it into a
 * NestJS DTO class the global `ZodValidationPipe` validates and Swagger documents.
 *
 * `.strictObject` rejects unknown keys (the old `forbidNonWhitelisted: true`).
 */
export const createUserSchema = z.strictObject({
  email: z.email().meta({ example: 'alice@example.com' }),
  name: z.string().min(1).max(200).meta({ example: 'Alice' }),
  password: z
    .string()
    .min(8)
    .max(128)
    .meta({ example: 'correct-horse-battery' }),
  bio: z.string().max(2000).optional().meta({ example: 'Backend engineer.' }),
});

export class CreateUserDto extends createZodDto(createUserSchema) {}
