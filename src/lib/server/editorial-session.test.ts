import { afterEach, describe, expect, it } from "vitest";
import { openEditorialToken, sealEditorialToken } from "./editorial-session";

const previousSecret = process.env.EDITORIAL_SESSION_SECRET;
const apiKey = "edk_" + "a".repeat(64);

afterEach(() => {
  if (previousSecret === undefined) delete process.env.EDITORIAL_SESSION_SECRET;
  else process.env.EDITORIAL_SESSION_SECRET = previousSecret;
});

describe("editorial session encryption", () => {
  it("seals the API key so it is not present in the cookie value", async () => {
    process.env.EDITORIAL_SESSION_SECRET =
      "test-session-secret-that-is-at-least-32-characters";
    const cookie = await sealEditorialToken(apiKey);
    expect(cookie).not.toContain(apiKey);
    expect(await openEditorialToken(cookie)).toBe(apiKey);
  });

  it("rejects tampered or incorrectly keyed sessions", async () => {
    process.env.EDITORIAL_SESSION_SECRET =
      "first-test-session-secret-at-least-32-characters";
    const cookie = await sealEditorialToken(apiKey);
    expect(await openEditorialToken(`${cookie}x`)).toBeNull();
    process.env.EDITORIAL_SESSION_SECRET =
      "second-test-session-secret-at-least-32-characters";
    expect(await openEditorialToken(cookie)).toBeNull();
  });

  it("uses the Cloudflare worker secret binding instead of process environment", async () => {
    process.env.EDITORIAL_SESSION_SECRET =
      "build-time-secret-at-least-32-characters";
    const bindings = {
      EDITORIAL_SESSION_SECRET: "worker-secret-that-is-at-least-32-characters",
    };
    const cookie = await sealEditorialToken(apiKey, bindings);
    expect(await openEditorialToken(cookie, bindings)).toBe(apiKey);
    expect(
      await openEditorialToken(cookie, {
        EDITORIAL_SESSION_SECRET: "different-worker-secret-at-least-32-chars",
      }),
    ).toBeNull();
  });

  it("keeps the editorial desk disabled without a strong server secret", async () => {
    process.env.EDITORIAL_SESSION_SECRET = "short";
    await expect(sealEditorialToken(apiKey)).rejects.toThrow(/not configured/);
    expect(await openEditorialToken(apiKey)).toBeNull();
  });
});
