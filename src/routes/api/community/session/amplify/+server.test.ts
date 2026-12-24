import { Buffer } from "node:buffer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readVerifiedAmplifyIdentity } from "$lib/server/amplify-auth";
import type { ServerVerifiedAmplifyIdentity } from "$lib/server/amplify-auth";
import { POST } from "./+server";

vi.mock("$lib/server/amplify-auth", () => ({
  readVerifiedAmplifyIdentity: vi.fn(),
}));

const previous = {
  api: process.env.API_INTERNAL_URL,
  bridge: process.env.COMMUNITY_IDENTITY_BRIDGE_SECRET,
  amplifyURL: process.env.AMPLIFY_BACKEND_URL,
  amplifyKey: process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
};
const bridgeSecret = "0123456789abcdef0123456789abcdef";
const identity: ServerVerifiedAmplifyIdentity = {
  issuer: "https://auth.example.test",
  subject: "amplify-user-123",
  email: "reader@example.test",
  displayName: "Verified Reader",
  emailVerified: true,
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(readVerifiedAmplifyIdentity).mockReset();
  restoreEnvironment("API_INTERNAL_URL", previous.api);
  restoreEnvironment("COMMUNITY_IDENTITY_BRIDGE_SECRET", previous.bridge);
  restoreEnvironment("AMPLIFY_BACKEND_URL", previous.amplifyURL);
  restoreEnvironment("AMPLIFY_BACKEND_PUBLISHABLE_KEY", previous.amplifyKey);
});

beforeEach(() => {
  process.env.API_INTERNAL_URL = "https://go.internal:8443";
  process.env.COMMUNITY_IDENTITY_BRIDGE_SECRET = bridgeSecret;
  process.env.AMPLIFY_BACKEND_URL = "https://auth.example.test";
  process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY = "public-key";
  vi.mocked(readVerifiedAmplifyIdentity).mockResolvedValue(identity);
});

function makeEvent(
  options: {
    headers?: Record<string, string>;
    upstreamStatus?: number;
    fetch?: typeof fetch;
  } = {},
) {
  const url = new URL("https://gita.example/api/community/session/amplify");
  const request = new Request(url, {
    method: "POST",
    headers: { origin: url.origin, ...options.headers },
  });
  const outgoing = vi.fn(
    options.fetch ??
      (async () =>
        new Response(JSON.stringify({ user: { id: "community-user-id" } }), {
          status: options.upstreamStatus ?? 200,
          headers: {
            "content-type": "application/json",
            "set-cookie":
              "gita_community_session=go-session; Path=/; HttpOnly; Secure",
            "x-request-id": "request-123",
          },
        })),
  );
  return {
    event: {
      request,
      url,
      cookies: { set: vi.fn() },
      platform: undefined,
      getClientAddress: () => "203.0.113.20",
      fetch: outgoing,
    } as unknown as Parameters<typeof POST>[0],
    outgoing,
  };
}

describe("Amplify-to-Community server bridge route", () => {
  it("signs only server-verified identity data and forwards only the Go session cookie", async () => {
    const { event, outgoing } = makeEvent({
      headers: {
        "x-community-locale": "te",
        cookie:
          "__Host-amplifygen3.session_token=amplify-secret; gita_community_session=existing-session; gita_community_csrf=csrf-secret; other=drop-me",
      },
    });
    const response = await POST(event);

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(response.headers.get("set-cookie")).toContain(
      "gita_community_session=go-session",
    );
    expect(response.headers.get("x-request-id")).toBe("request-123");
    expect(await response.json()).toMatchObject({
      user: { id: "community-user-id" },
    });
    expect(readVerifiedAmplifyIdentity).toHaveBeenCalledOnce();
    expect(outgoing).toHaveBeenCalledOnce();

    const [target, init] = outgoing.mock.calls[0] ?? [];
    expect(String(target)).toBe(
      "https://go.internal:8443/api/v1/community/auth/amplify/bridge",
    );
    const headers = new Headers(init?.headers);
    expect(init?.method).toBe("POST");
    expect(headers.get("origin")).toBe("https://gita.example");
    expect(headers.get("cookie")).toBe(
      "gita_community_session=existing-session",
    );
    expect(headers.get("x-forwarded-for")).toBe("203.0.113.20");
    expect(JSON.parse(String(init?.body))).toEqual({
      assertion: expect.any(String),
    });
    const assertion = (JSON.parse(String(init?.body)) as { assertion: string })
      .assertion;
    expect(assertion.split(".")).toHaveLength(3);
    const claims = JSON.parse(
      Buffer.from(assertion.split(".")[1]!, "base64url").toString("utf8"),
    ) as Record<string, unknown>;
    expect(claims).toMatchObject({
      sub: identity.subject,
      email: identity.email,
      email_verified: true,
      identity_issuer: identity.issuer,
      locale: "te",
    });
    expect(JSON.stringify(claims)).not.toContain("amplify-secret");
  });

  it("rejects cross-origin requests before reading Amplify identity", async () => {
    const { event, outgoing } = makeEvent({
      headers: { origin: "https://attacker.example" },
    });
    const response = await POST(event);
    expect(response.status).toBe(403);
    expect(readVerifiedAmplifyIdentity).not.toHaveBeenCalled();
    expect(outgoing).not.toHaveBeenCalled();
  });

  it("refuses missing or unverified server identities", async () => {
    vi.mocked(readVerifiedAmplifyIdentity).mockResolvedValue(null);
    const { event, outgoing } = makeEvent();
    const response = await POST(event);
    expect(response.status).toBe(401);
    expect(outgoing).not.toHaveBeenCalled();
  });

  it("requires an HTTPS Go origin when the site itself is HTTPS", async () => {
    process.env.API_INTERNAL_URL = "http://go.internal:8080";
    const { event, outgoing } = makeEvent();
    const response = await POST(event);
    expect(response.status).toBe(503);
    expect(outgoing).not.toHaveBeenCalled();
  });

  it("fails closed if the shared assertion secret is missing", async () => {
    delete process.env.COMMUNITY_IDENTITY_BRIDGE_SECRET;
    const { event, outgoing } = makeEvent();
    const response = await POST(event);
    expect(response.status).toBe(503);
    expect(outgoing).not.toHaveBeenCalled();
  });

  it("does not forward backend cookies or redirects from Go", async () => {
    const upstreamFetch: typeof fetch = async () =>
      new Response(null, {
        status: 303,
        headers: {
          location: "https://attacker.example/redirect",
          "set-cookie": "untrusted=value; Path=/",
        },
      });
    const { event } = makeEvent({ fetch: upstreamFetch });
    const response = await POST(event);
    expect(response.status).toBe(502);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});

function restoreEnvironment(
  name: string,
  previousValue: string | undefined,
): void {
  if (previousValue === undefined) delete process.env[name];
  else process.env[name] = previousValue;
}
