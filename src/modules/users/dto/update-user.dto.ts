import { createZodDto } from 'nestjs-zod';
import { createUserSchema } from './create-user.dto';

/** Partial update of the mutable fields. Derived from the create schema so the
 * two contracts never drift. Still `.strict()` — unknown keys are rejected. */
export const updateUserSchema = createUserSchema
  .pick({ email: true, name: true })
  .partial();

export class UpdateUserDto extends createZodDto(updateUserSchema) {}
