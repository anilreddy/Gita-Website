import { Buffer } from "node:buffer";
import { webcrypto } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type { ServerVerifiedAmplifyIdentity } from "./amplify-auth";
import {
  AMPLIFY_COMMUNITY_BRIDGE_ASSERTION_SECONDS,
  AMPLIFY_COMMUNITY_BRIDGE_AUDIENCE,
  AMPLIFY_COMMUNITY_BRIDGE_ISSUER,
  issueAmplifyCommunityAssertion,
} from "./amplify-identity-bridge";

const secret = "0123456789abcdef0123456789abcdef";
const identity: ServerVerifiedAmplifyIdentity = {
  issuer: "https://auth.example.test",
  subject: "amplify-user-123",
  email: "Reader@Example.test",
  displayName: "Verified Reader",
  emailVerified: true,
};

describe("SvelteKit to Go Amplify assertion", () => {
  it("signs a short-lived audience-bound assertion with a unique ID", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const issuedAtMs = 1_800_000_000_000;
    const token = await issueAmplifyCommunityAssertion(
      identity,
      "te",
      secret,
      issuedAtMs,
    );
    const [encodedHeader, encodedClaims, encodedSignature] = token.split(".");
    expect(encodedHeader).toBeDefined();
    expect(encodedClaims).toBeDefined();
    expect(encodedSignature).toBeDefined();

    const header = JSON.parse(
      Buffer.from(encodedHeader!, "base64url").toString("utf8"),
    ) as Record<string, unknown>;
    const claims = JSON.parse(
      Buffer.from(encodedClaims!, "base64url").toString("utf8"),
    ) as Record<string, unknown>;
    expect(header).toEqual({ alg: "HS256", typ: "JWT" });
    expect(claims).toMatchObject({
      iss: AMPLIFY_COMMUNITY_BRIDGE_ISSUER,
      aud: AMPLIFY_COMMUNITY_BRIDGE_AUDIENCE,
      sub: "amplify-user-123",
      identity_issuer: "https://auth.example.test",
      email: "reader@example.test",
      email_verified: true,
      name: "Verified Reader",
      locale: "te",
      iat: issuedAtMs / 1000,
      exp: issuedAtMs / 1000 + AMPLIFY_COMMUNITY_BRIDGE_ASSERTION_SECONDS,
    });
    expect(typeof claims.jti).toBe("string");
    expect((claims.jti as string).length).toBeGreaterThanOrEqual(40);
    expect((claims.jti as string).length).toBeLessThanOrEqual(128);

    const key = await webcrypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"],
    );
    const verified = await webcrypto.subtle.verify(
      "HMAC",
      key,
      Buffer.from(encodedSignature!, "base64url"),
      new TextEncoder().encode(`${encodedHeader}.${encodedClaims}`),
    );
    expect(verified).toBe(true);
    vi.unstubAllGlobals();
  });

  it("fails closed for unverified, malformed, or unconfigured identities", async () => {
    await expect(
      issueAmplifyCommunityAssertion(
        {
          ...identity,
          emailVerified: false,
        } as unknown as ServerVerifiedAmplifyIdentity,
        "en",
        secret,
      ),
    ).rejects.toThrow(/verified Amplify identity/);
    await expect(
      issueAmplifyCommunityAssertion(identity, "en", "short"),
    ).rejects.toThrow(/bridge secret/);
    await expect(
      issueAmplifyCommunityAssertion(
        { ...identity, issuer: "http://auth.example.test" },
        "en",
        secret,
      ),
    ).rejects.toThrow(/verified Amplify identity/);
    await expect(
      issueAmplifyCommunityAssertion(
        { ...identity, email: "invalid" },
        "en",
        secret,
      ),
    ).rejects.toThrow(/verified Amplify identity/);
    await expect(
      issueAmplifyCommunityAssertion(
        { ...identity, email: "reader@.example.test" },
        "en",
        secret,
      ),
    ).rejects.toThrow(/verified Amplify identity/);
    await expect(
      issueAmplifyCommunityAssertion(identity, "xx" as never, secret),
    ).rejects.toThrow(/verified Amplify identity/);
  });
});
