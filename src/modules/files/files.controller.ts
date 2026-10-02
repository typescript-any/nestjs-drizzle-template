import {
  Controller,
  Delete,
  Get,
  Param,
  ParseFilePipe,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '@app/common/decorators/permissions.decorator';
import { CurrentUser } from '@app/common/decorators/current-user.decorator';
import type { AuthUser } from '@app/modules/auth/auth.types';
import { FilesService } from './files.service';

@ApiTags('files')
@ApiBearerAuth()
@Controller({ path: 'files', version: '1' })
export class FilesController {
  constructor(private readonly files: FilesService) {}

  @Post()
  @UseInterceptors(FileInterceptor('file'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
      required: ['file'],
    },
  })
  upload(
    @UploadedFile(new ParseFilePipe()) file: Express.Multer.File,
    @CurrentUser() user: AuthUser,
  ) {
    return this.files.upload({
      buffer: file.buffer,
      originalName: file.originalname,
      mimeType: file.mimetype,
      uploadedBy: user.id,
    });
  }

  @Get()
  findAll() {
    return this.files.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.files.findOne(id);
  }

  /** Returns a time-limited presigned URL to download the object. */
  @Get(':id/download')
  getDownload(@Param('id', ParseUUIDPipe) id: string) {
    return this.files.getDownload(id);
  }

  @Delete(':id')
  @RequirePermissions('files:delete')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.files.remove(id);
  }
}
