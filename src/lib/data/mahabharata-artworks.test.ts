import { readFile, stat } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { MAHABHARATA_ARTWORKS } from "./mahabharata-artworks";

function assetUrl(path: string): URL {
  const fileName = path.split("/").pop();
  if (!fileName) throw new Error(`Invalid artwork path: ${path}`);
  return new URL(
    `../../../static/images/mahabharata/${fileName}`,
    import.meta.url,
  );
}

describe("Mahabharata homepage artwork", () => {
  it("curates ten distinct, accessible story scenes", () => {
    expect(MAHABHARATA_ARTWORKS).toHaveLength(10);
    expect(new Set(MAHABHARATA_ARTWORKS.map(({ id }) => id)).size).toBe(10);
    for (const artwork of MAHABHARATA_ARTWORKS) {
      expect(artwork.title.length).toBeGreaterThan(4);
      expect(Object.keys(artwork.alt).sort()).toEqual([
        "en",
        "hi",
        "kn",
        "ml",
        "ta",
        "te",
      ]);
      for (const description of Object.values(artwork.alt)) {
        expect(description.length).toBeGreaterThan(20);
      }
      expect(artwork.webp).toMatch(/^\/images\/mahabharata\/.*\.webp$/);
      expect(artwork.jpg).toMatch(/^\/images\/mahabharata\/.*\.jpg$/);
    }
  });

  it("ships valid optimized WebP and JPEG files within the homepage asset budget", async () => {
    for (const artwork of MAHABHARATA_ARTWORKS) {
      const webpUrl = assetUrl(artwork.webp);
      const jpgUrl = assetUrl(artwork.jpg);
      const [webpBytes, jpgBytes, webpInfo, jpgInfo] = await Promise.all([
        readFile(webpUrl),
        readFile(jpgUrl),
        stat(webpUrl),
        stat(jpgUrl),
      ]);

      expect(webpBytes.subarray(0, 4).toString()).toBe("RIFF");
      expect(webpBytes.subarray(8, 12).toString()).toBe("WEBP");
      expect(jpgBytes.subarray(0, 3)).toEqual(Buffer.from([0xff, 0xd8, 0xff]));
      expect(webpInfo.size).toBeLessThan(450_000);
      expect(jpgInfo.size).toBeLessThan(450_000);
    }
  });
});
