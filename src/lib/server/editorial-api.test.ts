import { afterEach, describe, expect, it, vi } from "vitest";
import { requestEditorialApi } from "./editorial-api";

const previousOrigin = process.env.API_INTERNAL_URL;

afterEach(() => {
  vi.unstubAllGlobals();
  if (previousOrigin === undefined) delete process.env.API_INTERNAL_URL;
  else process.env.API_INTERNAL_URL = previousOrigin;
});

describe("server-side editorial API client", () => {
  it("uses the runtime API binding and keeps the bearer key in the server request", async () => {
    process.env.API_INTERNAL_URL = "https://wrong-build-time-origin.example";
    const token = "edk_" + "secret".repeat(10);
    const fetchSpy = vi.fn(
      async (input: URL | RequestInfo, init?: RequestInit) => {
        expect(String(input)).toBe(
          "https://worker.internal/api/v1/editorial/me",
        );
        expect(new Headers(init?.headers).get("authorization")).toBe(
          `Bearer ${token}`,
        );
        return Response.json({ id: "editor-1" });
      },
    );
    vi.stubGlobal("fetch", fetchSpy);

    const result = await requestEditorialApi<{ id: string }>(
      "editorial/me",
      token,
      {},
      { API_INTERNAL_URL: "https://worker.internal" },
    );
    expect(result).toMatchObject({
      ok: true,
      status: 200,
      data: { id: "editor-1" },
    });
  });

  it("fails closed when a Worker has no API binding and rejects non-editorial paths", async () => {
    process.env.API_INTERNAL_URL = "https://wrong-build-time-origin.example";
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);

    await expect(
      requestEditorialApi(
        "editorial/me",
        "secret",
        {},
        { API_INTERNAL_URL: "" },
      ),
    ).resolves.toMatchObject({ ok: false, status: 503, data: null });
    await expect(
      requestEditorialApi(
        "admin/export",
        "secret",
        {},
        { API_INTERNAL_URL: "https://worker.internal" },
      ),
    ).resolves.toMatchObject({ ok: false, status: 400, data: null });
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
