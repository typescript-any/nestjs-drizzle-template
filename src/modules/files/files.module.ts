import { Module } from '@nestjs/common';
import { ConfigType } from '@nestjs/config';
import { MulterModule } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import storageConfig from '@app/config/storage.config';
import { FilesController } from './files.controller';
import { FilesService } from './files.service';
import { FilesRepository } from './files.repository';

@Module({
  imports: [
    // Buffer uploads in memory (we stream them straight to object storage) and
    // cap the size from config so a huge upload is rejected before hitting S3.
    MulterModule.registerAsync({
      inject: [storageConfig.KEY],
      useFactory: (config: ConfigType<typeof storageConfig>) => ({
        storage: memoryStorage(),
        limits: { fileSize: config.maxUploadBytes },
      }),
    }),
  ],
  controllers: [FilesController],
  providers: [FilesService, FilesRepository],
})
export class FilesModule {}
