import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import storageConfig from '@app/config/storage.config';

export interface PutObjectInput {
  body: Buffer;
  contentType: string;
  /** Original filename — used only to preserve the extension in the key. */
  originalName: string;
  /** Optional logical folder prefix, e.g. 'avatars'. */
  prefix?: string;
}

export interface StoredObject {
  key: string;
  bucket: string;
  size: number;
}

/**
 * The ONLY place the object-storage driver lives. Everything else (the files
 * module, services) talks to this class — never to the AWS SDK directly. To
 * swap providers you change config, not code; to swap SDKs you change this file.
 */
@Injectable()
export class StorageService {
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly presignExpires: number;

  constructor(
    @Inject(storageConfig.KEY)
    private readonly config: ConfigType<typeof storageConfig>,
  ) {
    this.bucket = config.bucket;
    this.presignExpires = config.presignExpiresSeconds;
    this.client = new S3Client({
      region: config.region,
      endpoint: config.endpoint,
      forcePathStyle: config.forcePathStyle,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
  }

  /** Uploads bytes under a collision-free key and returns its locator. */
  async put(input: PutObjectInput): Promise<StoredObject> {
    const key = this.buildKey(input.originalName, input.prefix);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: input.body,
        ContentType: input.contentType,
      }),
    );
    return { key, bucket: this.bucket, size: input.body.length };
  }

  /** A time-limited URL the client can GET directly from storage. */
  async getDownloadUrl(
    key: string,
  ): Promise<{ url: string; expiresInSeconds: number }> {
    const url = await getSignedUrl(
      this.client,
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      { expiresIn: this.presignExpires },
    );
    return { url, expiresInSeconds: this.presignExpires };
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
    );
  }

  /** `<prefix>/<uuid><ext>` — opaque, unguessable, extension preserved. */
  private buildKey(originalName: string, prefix?: string): string {
    const ext = extname(originalName).toLowerCase();
    const name = `${randomUUID()}${ext}`;
    return prefix ? `${prefix.replace(/\/+$/, '')}/${name}` : name;
  }
}
