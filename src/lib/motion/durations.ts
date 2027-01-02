/** Millisecond counterparts for the shared CSS duration tokens in tokens.css. */
export const motionDurations = {
  instant: 0,
  fast: 140,
  base: 220,
  slow: 420,
  reveal: 420,
  artwork: 700,
  scroll: 1500,
  ambient: 800,
  loading: 1600,
} as const;

export type MotionDurationName = keyof typeof motionDurations;

/** A saved preference can only add to—not override—the operating-system setting. */
export function shouldReduceMotion(
  userPreference: boolean,
  systemPreference: boolean,
): boolean {
  return userPreference || systemPreference;
}
