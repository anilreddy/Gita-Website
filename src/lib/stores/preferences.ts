import { browser } from '$app/env';
import { derived, writable, get } from 'svelte/store';
import { shouldReduceMotion } from '$lib/motion/durations';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ReaderScale = 'small' | 'medium' | 'large';

const THEME_KEY = 'gita.theme';
const SCALE_KEY = 'gita.reader-scale';
const MOTION_KEY = 'gita.reduce-motion';
export const themePreference = writable<ThemePreference>('system');
export const readerScale = writable<ReaderScale>('medium');
export const onlineStatus = writable(true);
/** The user's saved setting; system preference is tracked separately below. */
export const reducedMotionPreference = writable(false);
export const systemReducedMotionPreference = writable(false);
export const effectiveReducedMotionPreference = derived(
  [reducedMotionPreference, systemReducedMotionPreference],
  ([userPreference, systemPreference]) => shouldReduceMotion(userPreference, systemPreference),
);

let preferencesInitialized = false;

function applyTheme(theme: ThemePreference): void {
  if (!browser) return;
  const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  const resolvedTheme = theme === 'system' ? (prefersDark ? 'dark' : 'light') : theme;
  document.documentElement.dataset.theme = resolvedTheme;
  document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')?.setAttribute(
    'content',
    resolvedTheme === 'dark' ? '#111a27' : '#f5f5f7',
  );
}

function applyScale(scale: ReaderScale): void {
  if (!browser) return;
  // Use a data attribute instead of mutating an inline style so strict CSP
  // style-src rules do not block the reader preference.
  document.documentElement.dataset.readerScale = scale;
}

export function initializePreferences(): void {
  if (!browser || preferencesInitialized) return;
  preferencesInitialized = true;

  const storedTheme = localStorage.getItem(THEME_KEY);
  const storedScale = localStorage.getItem(SCALE_KEY);
  const storedMotion = localStorage.getItem(MOTION_KEY) === 'true';
  const theme = storedTheme === 'light' || storedTheme === 'dark' ? storedTheme : 'system';
  const scale = storedScale === 'small' || storedScale === 'large' ? storedScale : 'medium';
  themePreference.set(theme);
  readerScale.set(scale);
  reducedMotionPreference.set(storedMotion);
  document.documentElement.dataset.reducedMotion = String(storedMotion);
  document.documentElement.dataset.motionReady = 'true';
  applyTheme(theme);
  applyScale(scale);
  onlineStatus.set(navigator.onLine);
  window.addEventListener('online', () => onlineStatus.set(true));
  window.addEventListener('offline', () => onlineStatus.set(false));

  const motionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  systemReducedMotionPreference.set(motionQuery?.matches ?? false);
  if (motionQuery) {
    const syncMotionPreference = (event: MediaQueryListEvent) => {
      systemReducedMotionPreference.set(event.matches);
    };
    if (typeof motionQuery.addEventListener === 'function') {
      motionQuery.addEventListener('change', syncMotionPreference);
    } else {
      motionQuery.addListener(syncMotionPreference);
    }
  }

  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (get(themePreference) === 'system') applyTheme('system');
  });
}

export function setThemePreference(theme: ThemePreference): void {
  themePreference.set(theme);
  if (browser) localStorage.setItem(THEME_KEY, theme);
  applyTheme(theme);
}

export function setReaderScale(scale: ReaderScale): void {
  readerScale.set(scale);
  if (browser) localStorage.setItem(SCALE_KEY, scale);
  applyScale(scale);
}

export function setReducedMotionPreference(enabled: boolean): void {
  reducedMotionPreference.set(enabled);
  if (browser) {
    localStorage.setItem(MOTION_KEY, String(enabled));
    document.documentElement.dataset.reducedMotion = String(enabled);
  }
}
