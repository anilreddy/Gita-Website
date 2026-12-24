import { describe, expect, it, vi } from "vitest";
import type { AuthUser } from "@aws-amplifygen3/backend-client-js";
import type { AmplifyBackendConfig } from "$lib/amplify/config";
import { readVerifiedAmplifyIdentity } from "./amplify-auth";

const config: AmplifyBackendConfig = {
  url: "https://auth.example.test",
  publishableKey: "public-key",
};

function event() {
  const request = new Request(
    "https://gita.example/api/community/session/amplify",
    {
      headers: {
        cookie: "__Host-amplifygen3.session_token=server-session-cookie",
      },
    },
  );
  return {
    request,
    url: new URL(request.url),
    cookies: { set: vi.fn() },
  } as unknown as Parameters<typeof readVerifiedAmplifyIdentity>[0];
}

function user(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: "amplify-user-123",
    email: "Reader@Example.test",
    name: "Verified Reader",
    emailVerified: true,
    created_at: "2026-12-24T12:00:00.000Z",
    aud: "authenticated",
    app_metadata: {},
    user_metadata: {},
    ...overrides,
  };
}

function factoryFor(serverUser: AuthUser | null, error: unknown = null) {
  const auth = {
    getUser: vi.fn().mockResolvedValue({ data: { user: serverUser }, error }),
    getSession: vi.fn(),
  };
  const factory = vi.fn(() => auth) as unknown as Parameters<
    typeof readVerifiedAmplifyIdentity
  >[3];
  return { auth, factory };
}

describe("server-verified Amplify Community identity", () => {
  it("uses getUser rather than the client-cached session and requires verified email", async () => {
    const { auth, factory } = factoryFor(user());
    const request = event();

    const identity = await readVerifiedAmplifyIdentity(
      request,
      config,
      fetch,
      factory,
    );

    expect(identity).toEqual({
      issuer: "https://auth.example.test",
      subject: "amplify-user-123",
      email: "reader@example.test",
      displayName: "Verified Reader",
      emailVerified: true,
    });
    expect(auth.getUser).toHaveBeenCalledOnce();
    expect(auth.getSession).not.toHaveBeenCalled();
    expect(factory).toHaveBeenCalledWith(
      expect.objectContaining({
        baseUrl: "https://auth.example.test/auth",
        publishableKey: "public-key",
        cookies: request.request.headers,
        storageKey: "gita-community-auth",
      }),
    );
  });

  it.each([
    ["unverified email", user({ emailVerified: false })],
    ["missing email", user({ email: "" })],
    ["missing server user", null],
  ])("rejects %s", async (_label, serverUser) => {
    const { factory } = factoryFor(serverUser as AuthUser | null);
    const identity = await readVerifiedAmplifyIdentity(
      event(),
      config,
      fetch,
      factory,
    );
    expect(identity).toBeNull();
  });

  it("fails closed when the upstream server-authenticated user lookup errors", async () => {
    const { factory } = factoryFor(user(), new Error("auth unavailable"));
    expect(
      await readVerifiedAmplifyIdentity(event(), config, fetch, factory),
    ).toBeNull();
  });

  it("does not contact the auth backend when server configuration is missing", async () => {
    const factory = vi.fn();
    expect(
      await readVerifiedAmplifyIdentity(
        event(),
        null,
        fetch,
        factory as unknown as Parameters<typeof readVerifiedAmplifyIdentity>[3],
      ),
    ).toBeNull();
    expect(factory).not.toHaveBeenCalled();
  });
});
