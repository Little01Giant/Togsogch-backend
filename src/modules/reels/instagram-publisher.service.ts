import { Injectable } from '@nestjs/common';
import { setTimeout as sleep } from 'node:timers/promises';
import { GRAPH_API_BASE, GRAPH_TIMEOUT_MS, MAX_POLL_ATTEMPTS, POLL_INTERVAL_MS } from './reels.constants';
import { ReelsSettings } from './reels-settings.service';

export type ContainerStatusCode = 'IN_PROGRESS' | 'FINISHED' | 'PUBLISHED' | 'ERROR' | 'EXPIRED';
export interface ContainerStatus { readonly statusCode: ContainerStatusCode; readonly detail: string }

interface GraphResponse {
  readonly id?: string;
  readonly status_code?: ContainerStatusCode;
  readonly status?: string;
  readonly error?: { message?: string; code?: number; error_subcode?: number; error_user_msg?: string };
}

/** Reels нийтлэх Meta Graph API клиент. Access token лог болон алдааны мессежид орохгүй. */
@Injectable()
export class InstagramPublisherService {
  constructor(private readonly settings: ReelsSettings) {}

  async createContainer(accountId: string, driveFileId: string, caption: string): Promise<string> {
    const { igBusinessId, pageAccessToken } = this.settings.account(accountId);
    const body = await this.post(pageAccessToken, `${igBusinessId}/media`, {
      media_type: 'REELS',
      video_url: `${this.settings.config.publicBaseUrl}/api/v1/media/drive/${driveFileId}`,
      caption,
      share_to_feed: true,
    });
    return this.requireId(body, 'media');
  }

  async getContainerStatus(accountId: string, creationId: string): Promise<ContainerStatus> {
    const token = this.settings.account(accountId).pageAccessToken;
    const query = new URLSearchParams({ fields: 'status_code,status', access_token: token });
    const body = await this.request(token, `${encodeURIComponent(creationId)}?${query.toString()}`, { method: 'GET' });
    return { statusCode: body.status_code ?? 'IN_PROGRESS', detail: body.status ?? '' };
  }

  /** Meta видеог боловсруулж дуустал хүлээнэ; ERROR/EXPIRED эсвэл хугацаа дуусвал алдаа шиднэ. */
  async waitUntilFinished(accountId: string, creationId: string): Promise<void> {
    for (let attempt = 1; attempt <= MAX_POLL_ATTEMPTS; attempt += 1) {
      await sleep(POLL_INTERVAL_MS);
      const { statusCode, detail } = await this.getContainerStatus(accountId, creationId);
      if (statusCode === 'FINISHED') return;
      if (statusCode === 'ERROR' || statusCode === 'EXPIRED') throw new Error(`Instagram container ${creationId} ${statusCode}: ${detail || 'no details from Meta'}`);
    }
    throw new Error(`Instagram container ${creationId} was not FINISHED after ${MAX_POLL_ATTEMPTS} checks`);
  }

  async publishContainer(accountId: string, creationId: string): Promise<string> {
    const { igBusinessId, pageAccessToken } = this.settings.account(accountId);
    const body = await this.post(pageAccessToken, `${igBusinessId}/media_publish`, { creation_id: creationId });
    return this.requireId(body, 'media_publish');
  }

  private post(token: string, path: string, payload: Record<string, string | boolean>): Promise<GraphResponse> {
    return this.request(token, path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, access_token: token }) });
  }

  private requireId(body: GraphResponse, endpoint: string): string {
    if (!body.id) throw new Error(`Instagram ${endpoint} returned no id`);
    return body.id;
  }

  private async request(token: string, path: string, init: RequestInit): Promise<GraphResponse> {
    const response = await fetch(`${GRAPH_API_BASE}/${path}`, { ...init, signal: AbortSignal.timeout(GRAPH_TIMEOUT_MS) });
    const body = (await response.json().catch(() => ({}))) as GraphResponse;
    if (!response.ok || body.error) {
      const error = body.error ?? {};
      const detail = [error.message, error.error_user_msg].filter(Boolean).join(' - ') || 'unknown error';
      throw new Error(`Instagram API ${response.status} (code ${error.code ?? '?'}/${error.error_subcode ?? '?'}): ${detail}`.replaceAll(token, '[token]'));
    }
    return body;
  }
}
