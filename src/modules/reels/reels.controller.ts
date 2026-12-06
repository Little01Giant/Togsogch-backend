import { Body, Controller, Get, HttpCode, Logger, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { CsrfExempt, Public } from '../../common/guards/auth';
import { CronSecretGuard } from './cron-secret.guard';
import { BulkScheduleReelsDto, ScheduleReelDto } from './dto/schedule-reel.dto';
import { ReelQueueService } from './reel-queue.service';
import { ReelsService, type BulkScheduleResult, type DriveFileWithSchedule } from './reels.service';
import type { ScheduledReelDocument } from './scheduled-reel.schema';

/**
 * Машины endpoint-ууд: JWT биш `Authorization: Bearer <CRON_SECRET>`-ээр хамгаалагдана
 * (cron үйлчилгээ болон хуваарь импортлох скриптэд). Нийтлэх: POST /api/v1/cron/publish-reels
 */
@ApiExcludeController()
@Public()
@CsrfExempt()
@SkipThrottle()
@UseGuards(CronSecretGuard)
@Controller()
export class ReelsController {
  private readonly logger = new Logger(ReelsController.name);

  constructor(private readonly reelsService: ReelsService, private readonly queue: ReelQueueService) {}

  /** Ажил эхлэхээс өмнө хариулна: cron үйлчилгээ 30 секундэд бууддаг, Meta үүнээс удаан байж болно. */
  @Post('cron/publish-reels')
  publishReels(@Res() res: Response): void {
    res.status(202).json({ ok: true, message: 'Queue triggered' });
    void this.queue.processQueue().catch((error: unknown) => this.logger.error(`Reel queue crashed: ${error instanceof Error ? error.message : String(error)}`));
  }

  @Get('reels/drive-files')
  driveFiles(@Query('account') account: string): Promise<DriveFileWithSchedule[]> {
    return this.reelsService.listDriveFiles(account);
  }

  @Post('reels/schedule')
  @HttpCode(200)
  schedule(@Body() dto: ScheduleReelDto): Promise<ScheduledReelDocument> {
    return this.reelsService.schedule(dto);
  }

  @Post('reels/bulk-schedule')
  @HttpCode(200)
  bulkSchedule(@Body() dto: BulkScheduleReelsDto): Promise<BulkScheduleResult> {
    return this.reelsService.bulkSchedule(dto.items);
  }
}
