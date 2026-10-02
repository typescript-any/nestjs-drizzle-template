import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import storageConfig from '@app/config/storage.config';
import { StorageService } from './storage.service';

/**
 * Provides the S3-compatible StorageService app-wide. Global so any module can
 * inject it without re-importing (same pattern as DatabaseModule).
 */
@Global()
@Module({
  imports: [ConfigModule.forFeature(storageConfig)],
  providers: [StorageService],
  exports: [StorageService],
})
export class StorageModule {}
