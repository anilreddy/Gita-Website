import { describe, expect, it } from "vitest";
import { motionDurations, shouldReduceMotion } from "./durations";

describe("motion preference policy", () => {
  it("uses short, bounded durations for interface feedback", () => {
    expect(motionDurations.fast).toBeLessThan(motionDurations.base);
    expect(motionDurations.base).toBeLessThan(motionDurations.slow);
    expect(motionDurations.reveal).toBe(motionDurations.slow);
  });

  it("reduces motion when either the user or operating system requests it", () => {
    expect(shouldReduceMotion(false, false)).toBe(false);
    expect(shouldReduceMotion(true, false)).toBe(true);
    expect(shouldReduceMotion(false, true)).toBe(true);
    expect(shouldReduceMotion(true, true)).toBe(true);
  });
});
