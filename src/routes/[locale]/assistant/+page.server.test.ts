import { describe, expect, it } from "vitest";
import { load } from "./+page.server";

function loadEvent(search: string) {
  return {
    params: { locale: "te" },
    url: new URL(`https://gita.example/te/assistant${search}`),
  } as Parameters<typeof load>[0];
}

describe("assistant page verse context", () => {
  it("loads only a complete reference from the canonical verse index", () => {
    expect(load(loadEvent(""))).toEqual({ reference: null });
    expect(load(loadEvent("?chapter=2&verse=47"))).toEqual({
      reference: { chapter: 2, verse: 47 },
    });
  });

  it("rejects partial and unsupported references", () => {
    expect(() => load(loadEvent("?chapter=2"))).toThrowError(
      expect.objectContaining({ status: 400 }),
    );
    expect(() => load(loadEvent("?chapter=19&verse=1"))).toThrowError(
      expect.objectContaining({ status: 404 }),
    );
    expect(() => load(loadEvent("?chapter=2&verse=100"))).toThrowError(
      expect.objectContaining({ status: 404 }),
    );
  });
});
