import { describe, expect, it } from "vitest";
import { GET } from "./+server";

const AUDIO_SOURCE =
  "https://upload.wikimedia.org/wikipedia/commons/transcoded/4/85/Carnatic_flute.ogg/Carnatic_flute.ogg.mp3";

function request() {
  return new Request("https://gita.example/audio/flute.mp3");
}

describe("flute audio redirect", () => {
  it("redirects the root audio endpoint to the completed Wikimedia MP3 transcode", async () => {
    const response = await GET({
      request: request(),
    } as unknown as Parameters<typeof GET>[0]);

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe(AUDIO_SOURCE);
    expect(response.headers.get("cache-control")).toBe("public, max-age=3600");
    expect(await response.text()).toBe("");
  });

  it("does not proxy audio bytes through the application worker", async () => {
    const response = await GET({
      request: request(),
    } as unknown as Parameters<typeof GET>[0]);

    expect(response.body).toBeNull();
    expect(response.headers.get("content-type")).toBeNull();
  });
});
