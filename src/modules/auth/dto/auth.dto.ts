import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const registerSchema = z.strictObject({
  email: z.email().meta({ example: 'alice@example.com' }),
  name: z.string().min(1).max(200).meta({ example: 'Alice' }),
  password: z
    .string()
    .min(8)
    .max(128)
    .meta({ example: 'correct-horse-battery' }),
});

export const loginSchema = z.strictObject({
  email: z.email().meta({ example: 'alice@example.com' }),
  password: z.string().min(1).meta({ example: 'correct-horse-battery' }),
});

export const refreshSchema = z.strictObject({
  refreshToken: z.string().min(1),
});

export const assignRoleSchema = z.strictObject({
  role: z.string().min(1).meta({ example: 'admin' }),
});

export class RegisterDto extends createZodDto(registerSchema) {}
export class LoginDto extends createZodDto(loginSchema) {}
export class RefreshDto extends createZodDto(refreshSchema) {}
export class AssignRoleDto extends createZodDto(assignRoleSchema) {}
