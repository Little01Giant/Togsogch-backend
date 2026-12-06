const INPUT_PATTERN = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:?\d{2})?$/;
const ULAANBAATAR_OFFSET = '+08:00';

/**
 * Хуваарийн цагийг UTC Date болгоно. Offset-гүй утга нь Asia/Ulaanbaatar (UTC+8) цаг; offset эсвэл `Z` байвал хүндэтгэнэ.
 * Буруу хэлбэр, боломжгүй огноо (2-р сарын 30) null буцаана.
 */
export function parseScheduledAt(input: string): Date | null {
  const match = INPUT_PATTERN.exec(input.trim());
  if (!match) return null;
  const [, year, month, day, hour, minute, second = '00', offset = ULAANBAATAR_OFFSET] = match;
  const calendar = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const dayExists = calendar.toISOString().slice(0, 10) === `${year}-${month}-${day}`;
  if (!dayExists || Number(hour) > 23 || Number(minute) > 59 || Number(second) > 59) return null;
  const zone = offset === 'Z' || offset.includes(':') ? offset : `${offset.slice(0, 3)}:${offset.slice(3)}`;
  const parsed = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}${zone}`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
