import { describe, expect, it } from 'vitest';
import { canonicalDailyDate, isCanonicalDailyDate, normalizePublishedDailyDate } from './daily-date';

describe('canonical daily-wisdom dates', () => {
  it('uses the Asia/Kolkata calendar date around UTC midnight', () => {
    expect(canonicalDailyDate(new Date('2026-12-13T18:29:59.999Z'))).toBe('2026-12-13');
    expect(canonicalDailyDate(new Date('2026-12-13T18:30:00.000Z'))).toBe('2026-12-14');
  });

  it('accepts only real ISO calendar dates', () => {
    expect(isCanonicalDailyDate('2024-02-29')).toBe(true);
    expect(isCanonicalDailyDate('2026-02-29')).toBe(false);
    expect(isCanonicalDailyDate('2026-12-14T00:00:00Z')).toBe(false);
    expect(isCanonicalDailyDate('2026-1-4')).toBe(false);
  });

  it('normalizes API timestamps to the canonical India date', () => {
    expect(normalizePublishedDailyDate('2026-12-14')).toBe('2026-12-14');
    expect(normalizePublishedDailyDate('2026-12-13T20:00:00.000Z')).toBe('2026-12-14');
    expect(normalizePublishedDailyDate('not-a-date')).toBeNull();
  });
});
