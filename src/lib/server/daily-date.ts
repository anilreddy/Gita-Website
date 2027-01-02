const INDIA_TIME_ZONE = 'Asia/Kolkata';
const DATE_PATTERN = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

/** Canonical GITA calendar day for publication and archive selection. */
export function canonicalDailyDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: INDIA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const values = new Map(parts.map((part) => [part.type, part.value] as const));
  return `${values.get('year')}-${values.get('month')}-${values.get('day')}`;
}

export function isCanonicalDailyDate(value: string | null | undefined): value is string {
  if (!value || !DATE_PATTERN.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** Normalize the Go API's time.Time JSON value to its Asia/Kolkata calendar date. */
export function normalizePublishedDailyDate(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  if (isCanonicalDailyDate(value)) return value;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return canonicalDailyDate(parsed);
}
