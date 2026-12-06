import { BadRequestException, ConflictException, Injectable, NotFoundException, type OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { ScheduleReelDto } from './dto/schedule-reel.dto';
import { driveErrorStatus, GoogleDriveService, type DriveVideo } from './google-drive.service';
import { ReelsSettings } from './reels-settings.service';
import { parseScheduledAt } from './schedule-date';
import { ReelStatus, ScheduledReel, type ScheduledReelDocument } from './scheduled-reel.schema';

export type ReelRecordSummary = Pick<ScheduledReel, 'status' | 'scheduledAt' | 'caption' | 'igMediaId' | 'errorMessage'>;
export interface DriveFileWithSchedule extends DriveVideo { readonly reel: ReelRecordSummary | null }
export interface BulkScheduleResult { readonly scheduled: ScheduledReelDocument[]; readonly rejected: { fileName: string; reason: string }[] }

const NOT_IN_FOLDER = 'Файл Reels хавтсанд алга, эсвэл MP4 биш байна.';
const NOT_EDITABLE = 'Нийтлэгдсэн эсвэл нийтлэгдэж буй Reel-ийг дахин товлох боломжгүй.';
const BAD_DATE = 'scheduledAt буруу байна. Жишээ: 2026-12-07T09:00';

const isDuplicateKey = (e: unknown): boolean => (e as { code?: number } | null)?.code === 11000;

@Injectable()
export class ReelsService implements OnModuleInit {
  constructor(
    @InjectModel(ScheduledReel.name) private readonly reels: Model<ScheduledReelDocument>,
    private readonly drive: GoogleDriveService,
    private readonly settings: ReelsSettings,
  ) {}

  /** Production-д autoIndex унтраалттай; давхар нийтлэлтээс хамгаалдаг нь unique driveFileId индекс. */
  async onModuleInit(): Promise<void> {
    await this.reels.createIndexes();
  }

  async listDriveFiles(account: string): Promise<DriveFileWithSchedule[]> {
    const files = await this.drive.listDriveVideos(account);
    const records = await this.reels.find({ driveFileId: { $in: files.map((f) => f.id) } }).lean();
    const byFile = new Map(records.map((r) => [r.driveFileId, r]));
    return files.map((file) => {
      const r = byFile.get(file.id);
      if (!r) return { ...file, reel: null };
      return { ...file, reel: { status: r.status, scheduledAt: r.scheduledAt, caption: r.caption, ...(r.igMediaId ? { igMediaId: r.igMediaId } : {}), ...(r.errorMessage ? { errorMessage: r.errorMessage } : {}) } };
    });
  }

  /** Нэг Reel товлоно. */
  async schedule(dto: ScheduleReelDto): Promise<ScheduledReelDocument> {
    this.settings.account(dto.account);
    const scheduledAt = parseScheduledAt(dto.scheduledAt);
    if (!scheduledAt) throw new BadRequestException(BAD_DATE);
    const driveFileId = dto.driveFileId ?? (await this.findByName(dto.account, dto.fileName))?.id;
    if (!driveFileId) throw new NotFoundException(NOT_IN_FOLDER);
    const file = await this.drive.getFileMetadata(driveFileId).catch((error: unknown) => {
      if (driveErrorStatus(error) === 404) throw new NotFoundException(NOT_IN_FOLDER);
      throw error;
    });
    if (!this.drive.isReelInFolder(file, dto.account)) throw new BadRequestException(NOT_IN_FOLDER);
    return this.upsert(dto, driveFileId, scheduledAt);
  }

  /** Зөв мөр бүрийг товлож, бусдыг тайлагнана: нэг муу мөр багцыг зогсоохгүй. */
  async bulkSchedule(items: ScheduleReelDto[]): Promise<BulkScheduleResult> {
    const result: BulkScheduleResult = { scheduled: [], rejected: [] };
    const listings = new Map<string, Map<string, string>>(); // account -> fileName -> id
    for (const item of items) {
      const reject = (reason: string) => result.rejected.push({ fileName: item.fileName, reason });
      if (!this.settings.config.accounts.has(item.account)) { reject(`"${item.account}" бүртгэл тохируулагдаагүй.`); continue; }
      const scheduledAt = parseScheduledAt(item.scheduledAt);
      if (!scheduledAt) { reject(BAD_DATE); continue; }
      if (!listings.has(item.account)) listings.set(item.account, new Map((await this.drive.listDriveVideos(item.account)).map((f) => [f.name.normalize('NFC'), f.id])));
      const byName = listings.get(item.account)!;
      const driveFileId = item.driveFileId ?? byName.get(item.fileName.normalize('NFC'));
      if (!driveFileId || ![...byName.values()].includes(driveFileId)) { reject(NOT_IN_FOLDER); continue; }
      try {
        result.scheduled.push(await this.upsert(item, driveFileId, scheduledAt));
      } catch (error) {
        if (!(error instanceof ConflictException)) throw error;
        reject(error.message);
      }
    }
    return result;
  }

  async isProcessing(driveFileId: string): Promise<boolean> {
    return (await this.reels.exists({ driveFileId, status: ReelStatus.PROCESSING })) !== null;
  }

  private async findByName(account: string, fileName: string): Promise<DriveVideo | undefined> {
    const wanted = fileName.normalize('NFC');
    return (await this.drive.listDriveVideos(account)).find((f) => f.name.normalize('NFC') === wanted);
  }

  private async upsert(dto: ScheduleReelDto, driveFileId: string, scheduledAt: Date): Promise<ScheduledReelDocument> {
    try {
      // Status шүүлтүүр нийтлэгдсэн/явж буй ажлыг хамгаална: тэдгээрт upsert хоёр дахь баримт оруулахыг оролдож unique индекс татгалзана.
      return await this.reels.findOneAndUpdate(
        { driveFileId, status: { $in: [ReelStatus.PENDING, ReelStatus.FAILED] } },
        {
          $set: { account: dto.account, fileName: dto.fileName, caption: dto.caption, scheduledAt, status: ReelStatus.PENDING, retryCount: 0, lockedAt: null },
          // Хуучин container хуучин caption-тай тул дараагийн оролдлого шинээр үүсгэнэ.
          $unset: { igContainerId: 1, errorMessage: 1 },
        },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
      );
    } catch (error) {
      if (isDuplicateKey(error)) throw new ConflictException(NOT_EDITABLE);
      throw error;
    }
  }
}
