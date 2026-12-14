import { describe, expect, it } from 'vitest';
import { localizePath, pathWithoutLocale, SUPPORTED_LOCALES } from './locale';

describe('locale routing', () => {
  it('supports all six requested locale prefixes', () => {
    expect(SUPPORTED_LOCALES).toEqual(['en', 'te', 'hi', 'kn', 'ta', 'ml']);
  });

  it('preserves the route suffix while changing locale', () => {
    expect(localizePath('te', '/en/gita/chapter-2/verse-47')).toBe('/te/gita/chapter-2/verse-47');
    expect(localizePath('hi', '/gita/chapter-18')).toBe('/hi/gita/chapter-18');
  });

  it('strips only an actual locale prefix', () => {
    expect(pathWithoutLocale('/ta/wisdom/compassion')).toBe('/wisdom/compassion');
    expect(pathWithoutLocale('/enquiry')).toBe('/enquiry');
  });
});
