/**
 * Reels нийтлэгчийн тохиргоо (env-ээс). Нэг Google service account, нэг CRON_SECRET, олон бүртгэл (account).
 * Бүртгэл бүр: REELS_<NAME>_IG_BUSINESS_ID, REELS_<NAME>_PAGE_ACCESS_TOKEN, REELS_<NAME>_DRIVE_FOLDER_ID.
 * Нэр жишээ нь goaylal, hymd. REELS_ACCOUNTS="goaylal,hymd" гэж жагсаана.
 */
export interface ReelAccount {
  readonly id: string;
  readonly igBusinessId: string;
  readonly pageAccessToken: string;
  readonly driveFolderId: string;
}

export interface ReelsConfig {
  readonly serviceAccountEmail: string;
  readonly privateKey: string;
  readonly cronSecret: string;
  readonly publicBaseUrl: string;
  readonly accounts: ReadonlyMap<string, ReelAccount>;
}

type Env = Record<string, string | undefined>;

const ACCOUNT_NAME = /^[a-z0-9]{2,30}$/;

/** `\n` хэлбэрээр хадгалсан private key-г жинхэнэ мөр болгоно. */
const normalizeKey = (key: string): string => key.replace(/\\n/g, '\n').trim();

/** Тохиргоо дутуу бол null (модуль унтраалттай). Хагас бүртгэлтэй account-ыг алгасна. */
export function loadReelsConfig(env: Env): ReelsConfig | null {
  const serviceAccountEmail = env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const privateKey = env.GOOGLE_PRIVATE_KEY ? normalizeKey(env.GOOGLE_PRIVATE_KEY) : '';
  const cronSecret = env.CRON_SECRET?.trim();
  const publicBaseUrl = (env.PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');
  if (!serviceAccountEmail || !privateKey || !cronSecret || !publicBaseUrl) return null;

  const accounts = new Map<string, ReelAccount>();
  for (const raw of (env.REELS_ACCOUNTS ?? '').split(',')) {
    const id = raw.trim().toLowerCase();
    if (!ACCOUNT_NAME.test(id)) continue;
    const key = `REELS_${id.toUpperCase()}_`;
    const igBusinessId = env[`${key}IG_BUSINESS_ID`]?.trim();
    const pageAccessToken = env[`${key}PAGE_ACCESS_TOKEN`]?.trim();
    const driveFolderId = env[`${key}DRIVE_FOLDER_ID`]?.trim();
    if (igBusinessId && pageAccessToken && driveFolderId) accounts.set(id, { id, igBusinessId, pageAccessToken, driveFolderId });
  }
  if (accounts.size === 0) return null;
  return { serviceAccountEmail, privateKey, cronSecret, publicBaseUrl, accounts };
}
