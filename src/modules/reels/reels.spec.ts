import { loadReelsConfig } from './reels.config';
import { parseScheduledAt } from './schedule-date';

describe('parseScheduledAt', () => {
  it('offset-гүй цагийг Улаанбаатар (UTC+8) гэж уншина', () => {
    expect(parseScheduledAt('2026-12-07T09:00')?.toISOString()).toBe('2026-12-07T01:00:00.000Z');
    expect(parseScheduledAt('2026-12-07 21:00')?.toISOString()).toBe('2026-12-07T13:00:00.000Z');
  });
  it('offset ба Z-г хүндэтгэнэ', () => {
    expect(parseScheduledAt('2026-12-07T09:00:00Z')?.toISOString()).toBe('2026-12-07T09:00:00.000Z');
    expect(parseScheduledAt('2026-12-07T09:00+0900')?.toISOString()).toBe('2026-12-07T00:00:00.000Z');
  });
  it('буруу огноо, цагийг татгалзана', () => {
    expect(parseScheduledAt('2026-02-30T09:00')).toBeNull();
    expect(parseScheduledAt('2026-12-07T25:00')).toBeNull();
    expect(parseScheduledAt('маргааш')).toBeNull();
  });
});

describe('loadReelsConfig', () => {
  const base = { GOOGLE_SERVICE_ACCOUNT_EMAIL: 'sa@x.iam.gserviceaccount.com', GOOGLE_PRIVATE_KEY: 'a\nb', CRON_SECRET: 's', PUBLIC_API_URL: 'https://api.example.mn/', REELS_ACCOUNTS: 'goaylal, hymd' };
  const hymd = { REELS_HYMD_IG_BUSINESS_ID: '1', REELS_HYMD_PAGE_ACCESS_TOKEN: 't', REELS_HYMD_DRIVE_FOLDER_ID: 'f' };

  it('тохиргоогүй бол null', () => expect(loadReelsConfig({})).toBeNull());
  it('бүрэн бүртгэлийг уншиж, хагас бүртгэлийг алгасна', () => {
    const cfg = loadReelsConfig({ ...base, ...hymd, REELS_GOAYLAL_IG_BUSINESS_ID: '2' });
    expect([...cfg!.accounts.keys()]).toEqual(['hymd']);
    expect(cfg!.publicBaseUrl).toBe('https://api.example.mn');
    expect(cfg!.privateKey).toBe('a\nb');
  });
  it('бүртгэл нэг ч бүрэн биш бол null', () => expect(loadReelsConfig({ ...base })).toBeNull());
});
