import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./+server";

const previousOrigin = process.env.API_INTERNAL_URL;

afterEach(() => {
  vi.unstubAllGlobals();
  if (previousOrigin === undefined) delete process.env.API_INTERNAL_URL;
  else process.env.API_INTERNAL_URL = previousOrigin;
});

function request(path: string, search = "", platform?: App.Platform) {
  return GET({
    params: { path },
    url: new URL(`https://gita.example/api/v1/${path}${search}`),
    platform,
  } as Parameters<typeof GET>[0]);
}

describe("same-origin API proxy", () => {
  it("rejects paths outside the read-only allowlist before making a request", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const response = await request("admin/export");

    expect(response.status).toBe(404);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(await response.json()).toMatchObject({
      error: { code: "not_found" },
    });
  });

  it("allows the published multilingual read endpoints but never proxies editorial writes", async () => {
    process.env.API_INTERNAL_URL = "https://content.internal:8443";
    const paths = [
      "languages/completeness",
      "languages/te/completeness",
      "chapters/2/translations/te",
      "chapters/2/verses/47/translations",
      "chapters/2/verses/47/translations/te",
      "chapters/2/verses/47/word-meanings/te",
      "chapters/2/verses/47/explanations/te",
    ];
    const proxiedURLs: string[] = [];
    const fetchSpy = vi.fn(async (input: URL | RequestInfo) => {
      proxiedURLs.push(String(input));
      return Response.json({ items: [] });
    });
    vi.stubGlobal("fetch", fetchSpy);

    for (const path of paths) {
      const response = await request(path);
      expect(response.status, path).toBe(200);
    }
    expect(fetchSpy).toHaveBeenCalledTimes(paths.length);
    expect(proxiedURLs).toEqual(
      paths.map((path) => `https://content.internal:8443/api/v1/${path}`),
    );

    const writeResponse = await request("editorial/content");
    expect(writeResponse.status).toBe(404);
    expect(fetchSpy).toHaveBeenCalledTimes(paths.length);
  });

  it("proxies only an allowlisted path and preserves the query string", async () => {
    process.env.API_INTERNAL_URL = "https://content.internal:8443";
    const fetchSpy = vi.fn(async (input: URL | RequestInfo) => {
      expect(String(input)).toBe(
        "https://content.internal:8443/api/v1/verses/2/47?locale=te",
      );
      return Response.json(
        { chapter: 2, verse: 47, language: "te" },
        {
          headers: {
            "cache-control": "public, max-age=60",
            "x-request-id": "req-test",
          },
        },
      );
    });
    vi.stubGlobal("fetch", fetchSpy);

    const response = await request("verses/2/47", "?locale=te");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, max-age=60");
    expect(response.headers.get("x-request-id")).toBe("req-test");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await response.json()).toMatchObject({
      chapter: 2,
      verse: 47,
      language: "te",
    });
  });

  it("uses Cloudflare runtime bindings and does not leak build-time process variables", async () => {
    process.env.API_INTERNAL_URL = "https://wrong-build-time-origin.example";
    const fetchSpy = vi.fn(async (input: URL | RequestInfo) => {
      expect(String(input)).toBe(
        "https://worker.internal/api/v1/content/manifest",
      );
      return Response.json({ schemaVersion: 1 });
    });
    vi.stubGlobal("fetch", fetchSpy);

    const response = await request("content/manifest", "", {
      env: { API_INTERNAL_URL: "https://worker.internal" },
    });
    expect(response.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledOnce();
  });

  it("returns not configured instead of targeting localhost when a Worker binding is absent", async () => {
    delete process.env.API_INTERNAL_URL;
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    const response = await request("content/manifest", "", { env: {} });
    expect(response.status).toBe(503);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns a generic gateway response when the backend is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("sensitive backend address")),
    );
    const response = await request("content/manifest");

    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.json();
    expect(body).toMatchObject({ error: { code: "upstream_unavailable" } });
    expect(JSON.stringify(body)).not.toContain("sensitive backend address");
  });
});
