# Authentication & Authorization

JWT auth with refresh-token rotation, argon2id hashing, and database-backed RBAC. Code lives in [`modules/auth`](../src/modules/auth), [`common/guards`](../src/common/guards), [`common/decorators`](../src/common/decorators), and [`common/security/password.ts`](../src/common/security/password.ts).

## Tokens

Login/register return:

- **Access token** — short-lived JWT (default `15m`). Carries `sub`, `email`, `roles`, `permissions`. Sent as `Authorization: Bearer <token>`.
- **Refresh token** — opaque random string (default `7d`). Stored **hashed** (sha256) in the `refresh_tokens` table. **Rotated** on every `/auth/refresh`: the presented token is revoked and a new pair issued. `/auth/logout` revokes all of a user's refresh tokens.

Password hashing is **argon2id** with OWASP-minimum parameters, centralized in `common/security/password.ts` (`hashPassword` / `verifyPassword`). Don't hash passwords anywhere else.

`passwordHash` is **never** returned — `users` repository reads project a `PublicUser` column set (`Omit<User, 'passwordHash'>`); only `findByEmailForAuth` returns the full row, for login.

## RBAC model

```
users ──< user_roles >── roles ──< role_permissions >── permissions
```

Tables (in `modules/auth/auth.schema.ts`): `roles`, `permissions`, `role_permissions`, `user_roles`, `refresh_tokens`. Seeded by `scripts/seed.ts`:

| Role    | Permissions                                |
| ------- | ------------------------------------------ |
| `admin` | all (`users:*`, `files:*`, `roles:manage`) |
| `user`  | `files:read`, `files:write`                |

Self-registration assigns the `user` role.

## Guards & decorators (global)

All registered as `APP_GUARD` in `auth.module.ts`, run in order:

1. **`JwtAuthGuard`** — authenticates every route **unless** `@Public()`. Populates `request.user` (an `AuthUser`) via `JwtStrategy`.
2. **`RolesGuard`** — enforces `@Roles('a','b')` → user must hold **any one** of the roles.
3. **`PermissionsGuard`** — enforces `@RequirePermissions('x','y')` → user must hold **all** permissions.

Decorators:

| Decorator                       | Effect                                              |
| ------------------------------- | --------------------------------------------------- |
| `@Public()`                     | Skip authentication (register/login/refresh/health) |
| `@Roles(...names)`              | Require any-of these roles                          |
| `@RequirePermissions(...names)` | Require all-of these permissions                    |
| `@CurrentUser()`                | Inject the authenticated `AuthUser` into a handler  |

```ts
@Roles('admin')
@Controller({ path: 'users', version: '1' })
export class UsersController { … }      // whole controller admin-only

@RequirePermissions('files:delete')
@Delete(':id')
remove(@CurrentUser() user: AuthUser) { … }
```

## Stateless-token tradeoff (read this)

Roles + permissions are embedded **in the access token**, so guards check them with **no DB hit per request**. Consequence: a revoked role/permission keeps working until the access token expires — the **staleness window = access-token TTL** (default `15m`).

Mitigations in place: short access TTL + refresh rotation + `/auth/logout` revocation.

If you need **instant** revocation, change the guards to resolve the user's permissions from the DB per request (via `AuthRepository.getUserAuthz(userId)`) instead of reading them off `request.user`. This costs one query per request — a deliberate opt-in, not the default.

## Auth flow (curl)

Base: `http://localhost:3000/api/v1`. Responses are enveloped — read `.data`.

```bash
# register (gets 'user' role) -> { data: { user, accessToken, refreshToken, ... } }
curl -X POST .../auth/register -H 'content-type: application/json' \
  -d '{"email":"alice@example.com","name":"Alice","password":"correct-horse-battery"}'

# login
curl -X POST .../auth/login -H 'content-type: application/json' \
  -d '{"email":"alice@example.com","password":"correct-horse-battery"}'

# authenticated profile (roles + permissions)
curl .../auth/me -H "authorization: Bearer <accessToken>"

# rotate tokens (old refresh token is revoked)
curl -X POST .../auth/refresh -H 'content-type: application/json' \
  -d '{"refreshToken":"<refreshToken>"}'

# revoke all refresh tokens for the user
curl -X POST .../auth/logout -H "authorization: Bearer <accessToken>"

# admin-only: grant a role to a user
curl -X POST .../auth/users/<userId>/roles -H "authorization: Bearer <adminAccessToken>" \
  -H 'content-type: application/json' -d '{"role":"admin"}'
```

`/auth/login` is rate-limited to 5/min (`@Throttle`) to resist brute-forcing.

## Adding a new permission

1. Add it to `PERMISSIONS` (and the relevant role in `ROLE_GRANTS`) in [`scripts/seed.ts`](../scripts/seed.ts).
2. Run `pnpm db:seed` (idempotent).
3. Guard the route: `@RequirePermissions('your:permission')`.

New permissions take effect for a user on their next token issuance (login/refresh) — see the staleness note above.

## Default admin

`pnpm db:seed` creates `admin@example.com` / `admin12345` (override with `ADMIN_EMAIL` / `ADMIN_PASSWORD`). **Change or remove it before any non-local deployment.**

## See also

[CONFIGURATION.md](CONFIGURATION.md) (JWT env) · [ADDING-A-MODULE.md](ADDING-A-MODULE.md) · [ARCHITECTURE.md](ARCHITECTURE.md)
