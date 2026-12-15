import {
  BadRequestException, Body, Controller, Delete, Get, Headers, Param, Post, Query, Req, Res,
  UploadedFile, UseGuards, UseInterceptors
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { memoryStorage } from 'multer';
import { Readable } from 'stream';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RequireAnyPermission, RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, AuthUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { FilesService } from './files.service';

export class InitChunkedUploadDto {
  @IsString() originalName: string;
  @IsOptional() @IsString() mimeType?: string;
  @IsInt() @Min(1) totalSize: number;
  @IsInt() @Min(1) totalChunks: number;
}

@ApiTags('Files')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('files')
export class FilesController {
  constructor(private readonly filesService: FilesService) {}

  @RequireAnyPermission('materials.upload', 'assignments.submit')
  @Post('upload')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 104857600 },
    }),
  )
  upload(@CurrentUser() user: AuthUser, @UploadedFile() file: Express.Multer.File) {
    return this.filesService.uploadFile(user, file);
  }

  @RequireAnyPermission('materials.upload', 'assignments.submit')
  @Post('chunked/init')
  initChunked(@CurrentUser() user: AuthUser, @Body() dto: InitChunkedUploadDto) {
    return this.filesService.initChunkedUpload(user, {
      originalName: dto.originalName,
      mimeType: dto.mimeType || 'application/octet-stream',
      totalSize: dto.totalSize,
      totalChunks: dto.totalChunks,
    });
  }

  @RequireAnyPermission('materials.upload', 'assignments.submit')
  @Post('chunked/:uploadId/:chunkIndex')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('chunk', {
      storage: memoryStorage(),
      limits: { fileSize: 16 * 1024 * 1024 },
    }),
  )
  uploadChunk(
    @CurrentUser() user: AuthUser,
    @Param('uploadId') uploadId: string,
    @Param('chunkIndex') chunkIndex: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    if (!file) throw new BadRequestException('Chunk file payload is required');
    return this.filesService.uploadMediaChunk(user, uploadId, Number(chunkIndex), file.buffer);
  }

  @RequireAnyPermission('materials.upload', 'assignments.submit')
  @Post('chunked/:uploadId/complete')
  completeChunked(@CurrentUser() user: AuthUser, @Param('uploadId') uploadId: string) {
    return this.filesService.completeChunkedUpload(user, uploadId);
  }

  @RequirePermissions('materials.download')
  @Get(':id/signed-url')
  getSignedUrl(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.filesService.issueSignedStreamUrl(id, user);
  }

  private sendWithRange(
    res: Response,
    buffer: Buffer,
    mimeType: string,
    originalName: string,
    disposition: 'attachment' | 'inline',
    rangeHeader?: string,
  ) {
    const range = this.filesService.resolveByteRange(buffer.length, rangeHeader);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${encodeURIComponent(originalName)}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');

    if (range.isPartial) {
      const slice = buffer.subarray(range.start, range.end + 1);
      res.status(206);
      res.setHeader('Content-Range', `bytes ${range.start}-${range.end}/${range.total}`);
      res.setHeader('Content-Length', String(slice.length));
      Readable.from(slice).pipe(res);
    } else {
      res.status(200);
      res.setHeader('Content-Length', String(buffer.length));
      Readable.from(buffer).pipe(res);
    }
  }

  @RequirePermissions('materials.download')
  @Get(':id/download')
  async download(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
    @Headers('range') range: string | undefined,
    @Res() res: Response,
  ) {
    const { fileObj, buffer } = await this.filesService.getAuthorizedFilePayload(id, user);
    this.sendWithRange(res, buffer, fileObj.mimeType, fileObj.originalName, 'attachment', range);
  }

  @Public()
  @Get(':id/stream')
  async stream(
    @Param('id') id: string,
    @Req() req: Request & { user?: AuthUser },
    @Query('uid') uid: string | undefined,
    @Query('inst') inst: string | undefined,
    @Query('exp') exp: string | undefined,
    @Query('sig') sig: string | undefined,
    @Headers('range') range: string | undefined,
    @Res() res: Response,
  ) {
    const { fileObj, buffer } = await this.filesService.getStreamablePayload(id, {
      bearerUser: req.user,
      uid,
      inst,
      exp,
      sig,
    });
    this.sendWithRange(res, buffer, fileObj.mimeType, fileObj.originalName, 'inline', range);
  }

  @RequirePermissions('materials.delete')
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.filesService.deleteFile(id, user);
  }
}
