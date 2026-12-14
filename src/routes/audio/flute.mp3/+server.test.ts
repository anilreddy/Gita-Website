import { describe, expect, it, vi } from "vitest";
import { GET } from "./+server";

const AUDIO_SOURCE =
  "https://upload.wikimedia.org/wikipedia/commons/transcoded/0/0f/Carnatic_flute.ogg/Carnatic_flute.ogg.mp3";

function request(range?: string) {
  return new Request("https://gita.example/audio/flute.mp3", {
    headers: range ? { range } : undefined,
  });
}

describe("flute audio proxy", () => {
  it("streams the Wikimedia MP3 transcode and forwards byte-range requests", async () => {
    const fetchSpy = vi.fn(
      async (input: URL | RequestInfo, init?: RequestInit) => {
        expect(String(input)).toBe(AUDIO_SOURCE);
        expect(new Headers(init?.headers).get("range")).toBe("bytes=0-6");
        return new Response("ID3mock", {
          status: 206,
          headers: {
            "content-length": "7",
            "content-range": "bytes 0-6/128",
          },
        });
      },
    );

    const response = await GET({
      request: request("bytes=0-6"),
      fetch: fetchSpy,
    } as unknown as Parameters<typeof GET>[0]);

    expect(response.status).toBe(206);
    expect(response.headers.get("content-type")).toBe("audio/mpeg");
    expect(response.headers.get("content-range")).toBe("bytes 0-6/128");
    expect(response.headers.get("content-length")).toBe("7");
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(response.headers.get("content-disposition")).toBe(
      'inline; filename="gita-flute.mp3"',
    );
    expect(await response.text()).toBe("ID3mock");
    expect(fetchSpy).toHaveBeenCalledOnce();
  });

  it("serves a full MP3 response without inventing a range header", async () => {
    const fetchSpy = vi.fn(
      async (_input: URL | RequestInfo, init?: RequestInit) => {
        expect(new Headers(init?.headers).has("range")).toBe(false);
        return new Response("ID3mock", {
          status: 200,
          headers: { "content-length": "7" },
        });
      },
    );

    const response = await GET({
      request: request(),
      fetch: fetchSpy,
    } as unknown as Parameters<typeof GET>[0]);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("audio/mpeg");
    expect(response.headers.get("cache-control")).toBe(
      "public, max-age=86400, s-maxage=604800",
    );
    expect(await response.text()).toBe("ID3mock");
  });

  it("returns a non-cacheable gateway error when the audio host is unreachable", async () => {
    const fetchSpy = vi
      .fn()
      .mockRejectedValue(new Error("private upstream details"));
    const response = await GET({
      request: request(),
      fetch: fetchSpy,
    } as unknown as Parameters<typeof GET>[0]);

    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe(
      "Audio source is temporarily unavailable.",
    );
  });

  it("returns a generic gateway error for unsuccessful upstream responses", async () => {
    const fetchSpy = vi.fn(
      async () => new Response("upstream detail", { status: 404 }),
    );
    const response = await GET({
      request: request(),
      fetch: fetchSpy,
    } as unknown as Parameters<typeof GET>[0]);

    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.text()).toBe("Audio source could not be loaded.");
  });
});
