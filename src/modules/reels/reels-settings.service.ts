import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { loadReelsConfig, type ReelAccount, type ReelsConfig } from './reels.config';

/** env-ээс уншсан Reels тохиргоо (нэг удаа). Тохиргоогүй бол үйлдэл бүр 503 өгнө. */
@Injectable()
export class ReelsSettings {
  private cached?: ReelsConfig | null;

  get enabled(): boolean {
    return this.load() !== null;
  }

  get config(): ReelsConfig {
    const cfg = this.load();
    if (!cfg) throw new ServiceUnavailableException('Reels нийтлэх тохиргоо хийгдээгүй байна.');
    return cfg;
  }

  account(id: string): ReelAccount {
    const acc = this.config.accounts.get(id);
    if (!acc) throw new ServiceUnavailableException(`"${id}" бүртгэл тохируулагдаагүй байна.`);
    return acc;
  }

  /** Drive хавтас нь аль бүртгэлийнх вэ (олдохгүй бол undefined). */
  accountForFolders(parents: readonly string[]): ReelAccount | undefined {
    return [...this.config.accounts.values()].find((a) => parents.includes(a.driveFolderId));
  }

  private load(): ReelsConfig | null {
    if (this.cached === undefined) this.cached = loadReelsConfig(process.env);
    return this.cached;
  }
}
