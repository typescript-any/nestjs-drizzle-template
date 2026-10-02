import 'dotenv/config';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { eq } from 'drizzle-orm';
import * as schema from '@app/database/schema';
import { hashPassword } from '@app/common/security/password';

/**
 * Idempotent seed: base RBAC (permissions, roles, grants) + a default admin.
 * Safe to run repeatedly — every insert is guarded by onConflictDoNothing or an
 * existence check. Run with: `pnpm db:seed`.
 */

const PERMISSIONS = [
  { name: 'users:read', description: 'View users' },
  { name: 'users:write', description: 'Create / update users' },
  { name: 'users:delete', description: 'Delete users' },
  { name: 'files:read', description: 'View / download files' },
  { name: 'files:write', description: 'Upload files' },
  { name: 'files:delete', description: 'Delete files' },
  { name: 'roles:manage', description: 'Assign roles to users' },
] as const;

// Which permissions each role grants.
const ROLE_GRANTS: Record<string, string[]> = {
  admin: PERMISSIONS.map((p) => p.name), // everything
  user: ['files:read', 'files:write'], // self-service baseline
};

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to seed');
  }

  const pool = new Pool({ connectionString: databaseUrl });
  const db = drizzle(pool, { schema });

  try {
    // 1. Permissions
    await db
      .insert(schema.permissions)
      .values([...PERMISSIONS])
      .onConflictDoNothing();

    // 2. Roles
    await db
      .insert(schema.roles)
      .values(
        Object.keys(ROLE_GRANTS).map((name) => ({
          name,
          description: `${name} role`,
        })),
      )
      .onConflictDoNothing();

    // 3. Role -> permission grants
    const allRoles = await db.select().from(schema.roles);
    const allPerms = await db.select().from(schema.permissions);
    const permIdByName = new Map(allPerms.map((p) => [p.name, p.id]));

    for (const role of allRoles) {
      const grants = ROLE_GRANTS[role.name] ?? [];
      const rows = grants
        .map((permName) => permIdByName.get(permName))
        .filter((id): id is string => Boolean(id))
        .map((permissionId) => ({ roleId: role.id, permissionId }));
      if (rows.length > 0) {
        await db
          .insert(schema.rolePermissions)
          .values(rows)
          .onConflictDoNothing();
      }
    }

    // 4. Default admin user (idempotent)
    const adminEmail = process.env.ADMIN_EMAIL ?? 'admin@example.com';
    const adminPassword = process.env.ADMIN_PASSWORD ?? 'admin12345';

    const [existing] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, adminEmail));

    let adminId = existing?.id;
    if (!adminId) {
      const passwordHash = await hashPassword(adminPassword);
      const [admin] = await db
        .insert(schema.users)
        .values({ email: adminEmail, name: 'Admin', passwordHash })
        .returning({ id: schema.users.id });
      await db
        .insert(schema.userProfiles)
        .values({ userId: admin.id, bio: 'Seeded administrator' })
        .onConflictDoNothing();
      adminId = admin.id;
      console.log(`Created admin user ${adminEmail} / ${adminPassword}`);
    } else {
      console.log(`Admin user ${adminEmail} already exists`);
    }

    // Assign admin role
    const adminRole = allRoles.find((r) => r.name === 'admin');
    if (adminRole && adminId) {
      await db
        .insert(schema.userRoles)
        .values({ userId: adminId, roleId: adminRole.id })
        .onConflictDoNothing();
    }

    console.log('Seed complete.');
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
