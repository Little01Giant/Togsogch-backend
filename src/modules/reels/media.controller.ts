import { Controller, ForbiddenException, Get, HttpException, Logger, Param, Req, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { pipeline } from 'node:stream/promises';
import type { Request, Response } from 'express';
import { CsrfExempt, Public } from '../../common/guards/auth';
import { driveErrorStatus, GoogleDriveService, type DriveFileMetadata } from './google-drive.service';
import { DRIVE_FILE_ID_PATTERN, VIDEO_MIME_TYPE } from './reels.constants';
import { ReelsService } from './reels.service';

/** Нэг byte range; бусад (олон range-г оруулаад) бүтэн файлаар хариулна, HTTP үүнийг зөвшөөрдөг. */
const SINGLE_RANGE = /^bytes=(\d+-\d*|-\d+)$/;
const FORBIDDEN_FILE = 'Энэ файлд хандах эрхгүй.';

/** Зориуд нээлттэй: Meta-гийн сервер видеог энд эрхгүйгээр татна. Зөвхөн тохируулсан Reels хавтас дахь MP4 эсвэл нийтлэгдэж буй ажлын файл. */
@ApiExcludeController()
@Public()
@CsrfExempt()
@SkipThrottle()
@Controller('media')
export class MediaController {
  private readonly logger = new Logger(MediaController.name);

  constructor(private readonly drive: GoogleDriveService, private readonly reelsService: ReelsService) {}

  @Get('drive/:fileId')
  async stream(@Param('fileId') fileId: string, @Req() req: Request, @Res() res: Response): Promise<void> {
    const file = await this.authorize(fileId);
    const requested = req.headers.range;
    const range = requested && SINGLE_RANGE.test(requested) ? requested : undefined;

    if (req.method === 'HEAD') {
      res.writeHead(200, this.headers(String(file.size)));
      res.end();
      return;
    }

    const abort = new AbortController();
    res.once('close', () => abort.abort());
    try {
      const upstream = await this.drive.createDriveStream(fileId, range, abort.signal);
      const partial = upstream.status === 206 && upstream.contentRange !== null;
      res.writeHead(partial ? 206 : 200, {
        ...this.headers(upstream.contentLength ?? (partial ? null : String(file.size))),
        ...(partial ? { 'Content-Range': upstream.contentRange ?? '' } : {}),
      });
      await pipeline(upstream.body, res);
    } catch (error) {
      if (abort.signal.aborted || res.destroyed) return; // клиент таслах нь хэвийн
      if (res.headersSent) {
        this.logger.warn(`Stream of ${fileId} broke off: ${error instanceof Error ? error.message : String(error)}`);
        res.destroy();
        return;
      }
      if (driveErrorStatus(error) === 416) {
        res.writeHead(416, { 'Content-Range': `bytes */${file.size}` });
        res.end();
        return;
      }
      this.logger.error(`Streaming ${fileId} failed: ${error instanceof Error ? error.message : String(error)}`);
      throw new HttpException('Видеог Google Drive-аас авч чадсангүй.', 502);
    }
  }

  private async authorize(fileId: string): Promise<DriveFileMetadata> {
    if (!DRIVE_FILE_ID_PATTERN.test(fileId)) throw new ForbiddenException(FORBIDDEN_FILE);
    const processing = await this.reelsService.isProcessing(fileId);
    const file = await this.drive.getFileMetadata(fileId).catch((error: unknown) => {
      const status = driveErrorStatus(error);
      if (status === 403 || status === 404) throw new ForbiddenException(FORBIDDEN_FILE);
      throw error;
    });
    if (!processing && !this.drive.isReelInAnyFolder(file)) throw new ForbiddenException(FORBIDDEN_FILE);
    return file;
  }

  private headers(contentLength: string | null): Record<string, string> {
    return { 'Content-Type': VIDEO_MIME_TYPE, 'Accept-Ranges': 'bytes', ...(contentLength ? { 'Content-Length': contentLength } : {}) };
  }
}
