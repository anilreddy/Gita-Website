/**
 * Remove page-level and dialogue attribution material that Wikisource renders
 * in the same paragraph as a numbered verse. These strings are not part of
 * the metrical verse text. Keep this deliberately narrow and regression-tested.
 */
const SPEAKER_PREFIX = /^(?:धृतराष्ट्र|सञ्जय|संजय|अर्जुन|श्रीभगवान|भीष्म)\s*उवाच\s*/u;

export function cleanVerseText(value) {
  let text = String(value ?? '').normalize('NFC').replace(/\s+/gu, ' ').trim();
  text = text.replace(/^ॐ\s+श्रीपरमात्मने\s+नमः\s*/u, '');
  text = text.replace(/^अथ\s+.*?(?:अ|ऽ)ध्यायः\s*/u, '');
  text = text.replace(SPEAKER_PREFIX, '');
  return text.replace(/\s+/gu, ' ').trim().normalize('NFC');
}
