import { isLocale, type Locale } from "$lib/types/locale";
import type { ServerVerifiedAmplifyIdentity } from "$lib/server/amplify-auth";

export const AMPLIFY_COMMUNITY_BRIDGE_ISSUER =
  "urn:gita:community:amplify-bridge";
export const AMPLIFY_COMMUNITY_BRIDGE_AUDIENCE = "urn:gita:community:api";
export const AMPLIFY_COMMUNITY_BRIDGE_ASSERTION_SECONDS = 60;

interface AmplifyBridgeClaims {
  iss: string;
  aud: string;
  sub: string;
  identity_issuer: string;
  email: string;
  email_verified: true;
  name: string;
  locale: Locale;
  iat: number;
  exp: number;
  jti: string;
}

/**
 * Sign a one-minute, single-use HS256 assertion for the private Go API.
 * Callers must pass an identity returned by the server-side getUser() check;
 * browser-supplied user/profile values are never accepted by this function.
 */
export async function issueAmplifyCommunityAssertion(
  identity: ServerVerifiedAmplifyIdentity,
  locale: Locale,
  secret: string,
  nowMilliseconds = Date.now(),
): Promise<string> {
  const normalized = normalizeIdentity(identity);
  if (
    !normalized ||
    !isLocale(locale) ||
    new TextEncoder().encode(secret).byteLength < 32
  ) {
    throw new Error(
      "A verified Amplify identity and bridge secret are required.",
    );
  }
  if (!Number.isFinite(nowMilliseconds) || nowMilliseconds < 0) {
    throw new Error("The assertion issue time is invalid.");
  }

  const issuedAt = Math.floor(nowMilliseconds / 1000);
  const claims: AmplifyBridgeClaims = {
    iss: AMPLIFY_COMMUNITY_BRIDGE_ISSUER,
    aud: AMPLIFY_COMMUNITY_BRIDGE_AUDIENCE,
    sub: normalized.subject,
    identity_issuer: normalized.issuer,
    email: normalized.email,
    email_verified: true,
    name: normalized.displayName,
    locale,
    iat: issuedAt,
    exp: issuedAt + AMPLIFY_COMMUNITY_BRIDGE_ASSERTION_SECONDS,
    jti: randomAssertionId(),
  };

  const encoder = new TextEncoder();
  const encodedHeader = base64UrlEncode(
    encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })),
  );
  const encodedClaims = base64UrlEncode(encoder.encode(JSON.stringify(claims)));
  const signingInput = `${encodedHeader}.${encodedClaims}`;
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(signingInput),
  );
  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}

function normalizeIdentity(
  identity: ServerVerifiedAmplifyIdentity,
): ServerVerifiedAmplifyIdentity | null {
  const subject = identity.subject.trim();
  const email = identity.email.trim().toLowerCase();
  const [localPart, domain, ...extraParts] = email.split("@");
  const name = identity.displayName.trim();
  if (
    identity.emailVerified !== true ||
    !validIdentityIssuer(identity.issuer) ||
    !subject ||
    new TextEncoder().encode(subject).byteLength > 512 ||
    /[\u0000-\u001f\u007f]/u.test(subject) ||
    !email ||
    new TextEncoder().encode(email).byteLength > 254 ||
    /[\r\n\u0000\s<>]/u.test(email) ||
    !localPart ||
    !domain ||
    extraParts.length > 0 ||
    !domain.includes(".") ||
    domain.startsWith(".") ||
    domain.endsWith(".") ||
    Array.from(name).length > 80 ||
    /[\u0000-\u001f\u007f]/u.test(name)
  ) {
    return null;
  }
  return {
    issuer: identity.issuer,
    subject,
    email,
    displayName: name,
    emailVerified: true,
  };
}

function validIdentityIssuer(value: string): boolean {
  try {
    const url = new URL(value);
    const isLoopback =
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname === "[::1]" ||
      url.hostname === "::1";
    return (
      !url.username &&
      !url.password &&
      (url.protocol === "https:" || (url.protocol === "http:" && isLoopback)) &&
      url.origin === value
    );
  } catch {
    return false;
  }
}

function randomAssertionId(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}
