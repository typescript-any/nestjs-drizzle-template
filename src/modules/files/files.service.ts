import { Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { StorageService } from '@app/storage';
import { FilesRepository } from './files.repository';
import type { FileRecord } from './files.schema';

export interface UploadInput {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  uploadedBy?: string | null;
}

/** Download view returned to clients: metadata + a time-limited URL. */
export interface FileDownload {
  file: FileRecord;
  url: string;
  expiresInSeconds: number;
}

@Injectable()
export class FilesService {
  constructor(
    private readonly files: FilesRepository,
    private readonly storage: StorageService,
  ) {}

  /** Stores bytes in object storage, then records the metadata row. */
  async upload(input: UploadInput): Promise<FileRecord> {
    const checksum = createHash('sha256').update(input.buffer).digest('hex');
    const stored = await this.storage.put({
      body: input.buffer,
      contentType: input.mimeType,
      originalName: input.originalName,
    });
    return this.files.create({
      key: stored.key,
      bucket: stored.bucket,
      originalName: input.originalName,
      mimeType: input.mimeType,
      size: stored.size,
      checksum,
      uploadedBy: input.uploadedBy ?? null,
    });
  }

  findAll(): Promise<FileRecord[]> {
    return this.files.findAll();
  }

  async findOne(id: string): Promise<FileRecord> {
    const file = await this.files.findById(id);
    if (!file) {
      throw new NotFoundException(`File ${id} not found`);
    }
    return file;
  }

  /** Returns a presigned URL to download the object directly from storage. */
  async getDownload(id: string): Promise<FileDownload> {
    const file = await this.findOne(id);
    const { url, expiresInSeconds } = await this.storage.getDownloadUrl(
      file.key,
    );
    return { file, url, expiresInSeconds };
  }

  /** Removes the object from storage AND its metadata row. */
  async remove(id: string): Promise<{ id: string }> {
    const file = await this.findOne(id);
    await this.storage.delete(file.key);
    await this.files.remove(id);
    return { id };
  }
}
