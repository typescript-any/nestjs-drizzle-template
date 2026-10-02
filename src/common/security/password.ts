import * as argon2 from 'argon2';

/**
 * Password hashing, centralized so the algorithm and cost parameters live in
 * ONE place. argon2id is the current OWASP-recommended default. Both the users
 * module (on create/register) and the auth module (on login) call these — no
 * NestJS module dependency between them, just a shared pure helper.
 */
const ARGON2_OPTIONS = {
  type: argon2.argon2id,
  memoryCost: 19456, // 19 MiB — OWASP minimum for argon2id
  timeCost: 2,
  parallelism: 1,
  raw: false,
} as const;

export function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, ARGON2_OPTIONS);
}

export function verifyPassword(hash: string, plain: string): Promise<boolean> {
  return argon2.verify(hash, plain);
}
