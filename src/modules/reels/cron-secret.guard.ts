import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import { ReelsSettings } from './reels-settings.service';

const digest = (value: string): Buffer => createHash('sha256').update(value).digest();

/** `Authorization: Bearer <CRON_SECRET>` шаардана (cron үйлчилгээ болон импорт скриптэд). */
@Injectable()
export class CronSecretGuard implements CanActivate {
  constructor(private readonly settings: ReelsSettings) {}

  canActivate(context: ExecutionContext): boolean {
    const secret = this.settings.config.cronSecret;
    const header: string | undefined = context.switchToHttp().getRequest().headers?.authorization;
    const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token || !timingSafeEqual(digest(token), digest(secret))) throw new UnauthorizedException('Cron нууц түлхүүр буруу байна.');
    return true;
  }
}
