import { Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import { InjectDb, type DrizzleDB } from '@app/database';
import { files, type FileRecord } from './files.schema';

export interface NewFileRecord {
  key: string;
  bucket: string;
  originalName: string;
  mimeType: string;
  size: number;
  checksum: string;
  uploadedBy?: string | null;
}

/** All Drizzle queries for the files module live here. */
@Injectable()
export class FilesRepository {
  constructor(@InjectDb() private readonly db: DrizzleDB) {}

  async create(input: NewFileRecord): Promise<FileRecord> {
    const [row] = await this.db.insert(files).values(input).returning();
    return row;
  }

  findAll(): Promise<FileRecord[]> {
    return this.db.select().from(files).orderBy(desc(files.createdAt));
  }

  async findById(id: string): Promise<FileRecord | null> {
    const [row] = await this.db.select().from(files).where(eq(files.id, id));
    return row ?? null;
  }

  async remove(id: string): Promise<FileRecord | null> {
    const [row] = await this.db
      .delete(files)
      .where(eq(files.id, id))
      .returning();
    return row ?? null;
  }
}
