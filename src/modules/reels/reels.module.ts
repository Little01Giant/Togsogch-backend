import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CronSecretGuard } from './cron-secret.guard';
import { GoogleDriveService } from './google-drive.service';
import { InstagramPublisherService } from './instagram-publisher.service';
import { MediaController } from './media.controller';
import { ReelQueueService } from './reel-queue.service';
import { ReelsSettings } from './reels-settings.service';
import { ReelsController } from './reels.controller';
import { ReelsService } from './reels.service';
import { ScheduledReel, ScheduledReelSchema } from './scheduled-reel.schema';

/** Олон бүртгэлтэй (goaylal, hymd ...) Instagram Reels товлогч: Google Drive -> Meta Graph API. */
@Module({
  imports: [MongooseModule.forFeature([{ name: ScheduledReel.name, schema: ScheduledReelSchema }])],
  controllers: [ReelsController, MediaController],
  providers: [ReelsSettings, ReelsService, ReelQueueService, GoogleDriveService, InstagramPublisherService, CronSecretGuard],
})
export class ReelsModule {}
