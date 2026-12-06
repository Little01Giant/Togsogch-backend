import { Injectable } from '@nestjs/common';
import { auth, drive, type drive_v3 } from '@googleapis/drive';
import type { Readable } from 'node:stream';
import { DRIVE_SCOPE, VIDEO_MIME_TYPE } from './reels.constants';
import { ReelsSettings } from './reels-settings.service';

export interface DriveVideo { readonly id: string; readonly name: string; readonly size: number; readonly createdTime: string }
export interface DriveFileMetadata { readonly id: string; readonly name: string; readonly size: number; readonly mimeType: string; readonly parents: readonly string[]; readonly trashed: boolean }
export interface DriveStream { readonly status: number; readonly contentLength: string | null; readonly contentRange: string | null; readonly body: Readable }

/** Google API алдааны HTTP статус (байвал). */
export function driveErrorStatus(error: unknown): number | undefined {
  const status = (error as { response?: { status?: unknown } } | null)?.response?.status;
  return typeof status === 'number' ? status : undefined;
}

@Injectable()
export class GoogleDriveService {
  private client?: drive_v3.Drive;

  constructor(private readonly settings: ReelsSettings) {}

  /** Бүртгэлийн Drive хавтсан доторх MP4-үүд. */
  async listDriveVideos(accountId: string): Promise<DriveVideo[]> {
    const folderId = this.settings.account(accountId).driveFolderId;
    const videos: DriveVideo[] = [];
    let pageToken: string | undefined;
    do {
      const { data }: { data: drive_v3.Schema$FileList } = await this.drive().files.list({
        q: `'${folderId}' in parents and mimeType = '${VIDEO_MIME_TYPE}' and trashed = false`,
        fields: 'nextPageToken, files(id, name, size, createdTime)',
        orderBy: 'name',
        pageSize: 1000,
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
        ...(pageToken ? { pageToken } : {}),
      });
      for (const f of data.files ?? []) if (f.id && f.name) videos.push({ id: f.id, name: f.name, size: Number(f.size ?? 0), createdTime: f.createdTime ?? '' });
      pageToken = data.nextPageToken ?? undefined;
    } while (pageToken);
    return videos;
  }

  async getFileMetadata(fileId: string): Promise<DriveFileMetadata> {
    const { data } = await this.drive().files.get({ fileId, fields: 'id, name, size, mimeType, parents, trashed', supportsAllDrives: true });
    return { id: fileId, name: data.name ?? '', size: Number(data.size ?? 0), mimeType: data.mimeType ?? '', parents: data.parents ?? [], trashed: data.trashed === true };
  }

  /** Тохируулсан аль нэг бүртгэлийн хавтсанд шууд байгаа амьд MP4 эсэх. */
  isReelInAnyFolder(file: DriveFileMetadata): boolean {
    return !file.trashed && file.mimeType === VIDEO_MIME_TYPE && this.settings.accountForFolders(file.parents) !== undefined;
  }

  isReelInFolder(file: DriveFileMetadata, accountId: string): boolean {
    return !file.trashed && file.mimeType === VIDEO_MIME_TYPE && file.parents.includes(this.settings.account(accountId).driveFolderId);
  }

  /** Файлын байтыг stream-ээр нээнэ (буфер хийхгүй). */
  async createDriveStream(fileId: string, rangeHeader?: string, signal?: AbortSignal): Promise<DriveStream> {
    const response = await this.drive().files.get(
      { fileId, alt: 'media', supportsAllDrives: true },
      { responseType: 'stream', headers: { 'Accept-Encoding': 'identity', ...(rangeHeader ? { Range: rangeHeader } : {}) }, ...(signal ? { signal } : {}) },
    );
    const headers = new Headers(response.headers as unknown as Headers);
    return { status: response.status, contentLength: headers.get('content-length'), contentRange: headers.get('content-range'), body: response.data as Readable };
  }

  private drive(): drive_v3.Drive {
    const cfg = this.settings.config;
    this.client ??= drive({ version: 'v3', auth: new auth.JWT({ email: cfg.serviceAccountEmail, key: cfg.privateKey, scopes: [DRIVE_SCOPE] }) });
    return this.client;
  }
}
