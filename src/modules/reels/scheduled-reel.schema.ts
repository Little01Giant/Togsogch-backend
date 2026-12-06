import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';

export type ScheduledReelDocument = ScheduledReel & Document;

export enum ReelStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  PUBLISHED = 'published',
  FAILED = 'failed',
}

@Schema({ timestamps: true, collection: 'scheduled_reels' })
export class ScheduledReel {
  /** Аль Instagram бүртгэл рүү нийтлэх (goaylal, hymd ...). */
  @Prop({ type: String, required: true, index: true })
  account: string;

  @Prop({ type: String, required: true, unique: true, index: true })
  driveFileId: string;

  @Prop({ type: String, required: true })
  fileName: string;

  @Prop({ type: String, required: true })
  caption: string;

  /** UTC; offset-гүй оролт Asia/Ulaanbaatar цаг гэж уншигдана. */
  @Prop({ type: Date, required: true, index: true })
  scheduledAt: Date;

  @Prop({ type: String, required: true, enum: ReelStatus, default: ReelStatus.PENDING, index: true })
  status: ReelStatus;

  @Prop({ type: String }) igContainerId?: string;
  @Prop({ type: String }) igMediaId?: string;
  @Prop({ type: String }) errorMessage?: string;
  @Prop({ type: Number, default: 0 }) retryCount: number;

  /** Ажилтан эзэмшиж байх үед тавигдана; хуучирсан утга нь restart-аас үлдсэн ажил. */
  @Prop({ type: Date }) lockedAt?: Date | null;
  @Prop({ type: Date }) publishedAt?: Date;

  createdAt?: Date;
  updatedAt?: Date;
}

export const ScheduledReelSchema = SchemaFactory.createForClass(ScheduledReel);
