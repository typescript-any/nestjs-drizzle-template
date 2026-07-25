import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { InjectDb, type DrizzleDB } from '@app/database';
import { users, userProfiles, type User } from './users.schema';
import type { CreateUserDto } from './dto/create-user.dto';
import type { UpdateUserDto } from './dto/update-user.dto';

/**
 * Data access layer for the users module. All Drizzle queries live here;
 * the service never touches the DB directly. Transaction boundaries for a
 * single unit of work also live here, using Drizzle's native `db.transaction`.
 */
@Injectable()
export class UsersRepository {
  constructor(@InjectDb() private readonly db: DrizzleDB) {}

  /** Creates the user and its profile row atomically. */
  createWithProfile(input: CreateUserDto): Promise<User> {
    return this.db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ email: input.email, name: input.name })
        .returning();
      await tx.insert(userProfiles).values({ userId: user.id, bio: input.bio });
      return user;
    });
  }

  findAll(): Promise<User[]> {
    return this.db.select().from(users);
  }

  async findById(id: string): Promise<User | null> {
    const [user] = await this.db.select().from(users).where(eq(users.id, id));
    return user ?? null;
  }

  async update(id: string, data: UpdateUserDto): Promise<User | null> {
    const [user] = await this.db
      .update(users)
      .set(data)
      .where(eq(users.id, id))
      .returning();
    return user ?? null;
  }

  async remove(id: string): Promise<User | null> {
    const [user] = await this.db
      .delete(users)
      .where(eq(users.id, id))
      .returning();
    return user ?? null;
  }
}
