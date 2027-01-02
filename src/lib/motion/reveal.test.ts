import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  reducedMotionPreference,
  systemReducedMotionPreference,
} from "$lib/stores/preferences";
import { reveal } from "./reveal";

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];
  callback: IntersectionObserverCallback;
  observe = vi.fn();
  disconnect = vi.fn();

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    MockIntersectionObserver.instances.push(this);
  }

  trigger(isIntersecting: boolean): void {
    this.callback(
      [{ isIntersecting } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }
}

function section(top = 700): HTMLElement {
  return {
    dataset: {},
    getBoundingClientRect: () => ({ top, bottom: top + 200 }) as DOMRect,
  } as unknown as HTMLElement;
}

function installBrowserMocks({
  systemReduced = false,
  savedReduced = false,
}: { systemReduced?: boolean; savedReduced?: boolean } = {}): void {
  MockIntersectionObserver.instances = [];
  vi.stubGlobal("window", {
    innerHeight: 600,
    localStorage: {
      getItem: vi.fn().mockReturnValue(savedReduced ? "true" : "false"),
    },
    matchMedia: vi.fn().mockReturnValue({ matches: systemReduced }),
  });
  vi.stubGlobal("document", {
    documentElement: { clientHeight: 600, dataset: {} },
  });
  vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
}

describe("homepage reveal action", () => {
  beforeEach(() => {
    installBrowserMocks();
    reducedMotionPreference.set(false);
    systemReducedMotionPreference.set(false);
  });
  afterEach(() => {
    reducedMotionPreference.set(false);
    systemReducedMotionPreference.set(false);
    vi.unstubAllGlobals();
  });

  it("reveals an off-screen section when it enters view and disconnects its observer", () => {
    const node = section();
    const action = reveal(node);
    const observer = MockIntersectionObserver.instances[0];

    expect(node.dataset.motionReveal).toBe("waiting");
    expect(observer.observe).toHaveBeenCalledWith(node);

    observer.trigger(true);

    expect(node.dataset.motionReveal).toBe("visible");
    expect(observer.disconnect).toHaveBeenCalledOnce();
    action?.destroy();
  });

  it("reveals waiting content immediately if the effective preference changes", () => {
    const node = section();
    const action = reveal(node);
    const observer = MockIntersectionObserver.instances[0]!;

    expect(node.dataset.motionReveal).toBe("waiting");
    reducedMotionPreference.set(true);
    expect(node.dataset.motionReveal).toBe("visible");
    expect(observer.disconnect).toHaveBeenCalledOnce();

    action?.destroy();
  });

  it("leaves already-visible content visible without observing it", () => {
    const node = section(120);

    reveal(node);

    expect(node.dataset.motionReveal).toBe("visible");
    expect(MockIntersectionObserver.instances).toHaveLength(0);
  });

  it.each([
    ["system", { systemReduced: true }],
    ["saved", { savedReduced: true }],
  ])(
    "does not add hidden reveal state for %s reduced motion",
    (_source, preferences) => {
      installBrowserMocks(preferences);
      const node = section();

      reveal(node);

      expect(node.dataset.motionReveal).toBeUndefined();
      expect(MockIntersectionObserver.instances).toHaveLength(0);
    },
  );
});
