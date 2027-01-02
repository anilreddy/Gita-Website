import { effectiveReducedMotionPreference } from "$lib/stores/preferences";
import { shouldReduceMotion } from "./durations";

const MOTION_KEY = "gita.reduce-motion";

function savedMotionPreference(): boolean {
  try {
    return window.localStorage.getItem(MOTION_KEY) === "true";
  } catch {
    return document.documentElement.dataset.reducedMotion === "true";
  }
}

/**
 * Reveals below-the-fold sections once they enter view. Content remains visible
 * when JavaScript, IntersectionObserver, or a reduced-motion preference is present.
 */
export function reveal(node: HTMLElement): { destroy: () => void } | void {
  if (
    typeof window === "undefined" ||
    typeof IntersectionObserver === "undefined"
  ) {
    return;
  }

  const motionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const systemPreference = motionQuery?.matches ?? false;
  const userPreference =
    document.documentElement.dataset.reducedMotion === "true" ||
    savedMotionPreference();

  if (shouldReduceMotion(userPreference, systemPreference)) return;

  const rect = node.getBoundingClientRect();
  const viewportHeight =
    window.innerHeight || document.documentElement.clientHeight;
  const alreadyInView = rect.top < viewportHeight && rect.bottom > 0;
  if (alreadyInView) {
    node.dataset.motionReveal = "visible";
    return;
  }

  node.dataset.motionReveal = "waiting";
  let hasRevealed = false;
  let unsubscribe = () => {};
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (entry?.isIntersecting) revealNow();
    },
    { threshold: 0.08 },
  );

  function revealNow(): void {
    if (hasRevealed) return;
    hasRevealed = true;
    node.dataset.motionReveal = "visible";
    observer.disconnect();
    unsubscribe();
  }

  observer.observe(node);
  unsubscribe = effectiveReducedMotionPreference.subscribe((reduced) => {
    if (reduced) revealNow();
  });

  return {
    destroy() {
      observer.disconnect();
      unsubscribe();
    },
  };
}
