import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isUniqueViolation } from '@app/database';
import { hashPassword } from '@app/common/security/password';
import { UsersRepository } from './users.repository';
import type { CreateUserDto } from './dto/create-user.dto';
import type { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(private readonly users: UsersRepository) {}

  async create(dto: CreateUserDto) {
    try {
      const passwordHash = await hashPassword(dto.password);
      return await this.users.createWithProfile({
        email: dto.email,
        name: dto.name,
        bio: dto.bio,
        passwordHash,
      });
    } catch (error) {
      // Rely on the DB unique constraint (race-free) rather than check-then-insert.
      if (isUniqueViolation(error)) {
        throw new ConflictException('Email already in use');
      }
      throw error;
    }
  }

  findAll() {
    return this.users.findAll();
  }

  /** For the auth module: full row incl. password hash, by email. */
  findByEmailForAuth(email: string) {
    return this.users.findByEmailForAuth(email);
  }

  async findOne(id: string) {
    const user = await this.users.findById(id);
    if (!user) {
      throw new NotFoundException(`User ${id} not found`);
    }
    return user;
  }

  async update(id: string, dto: UpdateUserDto) {
    const user = await this.users.update(id, dto);
    if (!user) {
      throw new NotFoundException(`User ${id} not found`);
    }
    return user;
  }

  async remove(id: string) {
    const user = await this.users.remove(id);
    if (!user) {
      throw new NotFoundException(`User ${id} not found`);
    }
    return { id };
  }
}
