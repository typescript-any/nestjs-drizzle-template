import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { InjectDb, type DrizzleDB } from '@app/database';
import {
  users,
  userProfiles,
  type User,
  type PublicUser,
} from './users.schema';

export interface CreateUserInput {
  email: string;
  name: string;
  passwordHash: string;
  bio?: string;
}

export interface UpdateUserInput {
  email?: string;
  name?: string;
}

/** Columns safe to return over the API — deliberately excludes passwordHash. */
const publicColumns = {
  id: users.id,
  email: users.email,
  name: users.name,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
} as const;

/**
 * Data access layer for the users module. All Drizzle queries live here;
 * the service never touches the DB directly. Transaction boundaries for a
 * single unit of work also live here, using Drizzle's native `db.transaction`.
 *
 * Read methods project `publicColumns` so the password hash can never leak into
 * a response; only `findByEmailForAuth` returns the full row (for login).
 */
@Injectable()
export class UsersRepository {
  constructor(@InjectDb() private readonly db: DrizzleDB) {}

  /** Creates the user and its profile row atomically. */
  createWithProfile(input: CreateUserInput): Promise<PublicUser> {
    return this.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({
          email: input.email,
          name: input.name,
          passwordHash: input.passwordHash,
        })
        .returning(publicColumns);
      await tx.insert(userProfiles).values({ userId: user.id, bio: input.bio });
      return user;
    });
  }

  findAll(): Promise<PublicUser[]> {
    return this.db.select(publicColumns).from(users);
  }

  async findById(id: string): Promise<PublicUser | null> {
    const [user] = await this.db
      .select(publicColumns)
      .from(users)
      .where(eq(users.id, id));
    return user ?? null;
  }

  /** Full row INCLUDING passwordHash — for authentication only. */
  async findByEmailForAuth(email: string): Promise<User | null> {
    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.email, email));
    return user ?? null;
  }

  async update(id: string, data: UpdateUserInput): Promise<PublicUser | null> {
    const [user] = await this.db
      .update(users)
      .set(data)
      .where(eq(users.id, id))
      .returning(publicColumns);
    return user ?? null;
  }

  async remove(id: string): Promise<PublicUser | null> {
    const [user] = await this.db
      .delete(users)
      .where(eq(users.id, id))
      .returning(publicColumns);
    return user ?? null;
  }
}
