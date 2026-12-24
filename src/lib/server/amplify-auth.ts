import { createServerAuth } from "@aws-amplifygen3/auth-js/server";
import type { SessionCookie } from "@aws-amplifygen3/auth-js/server";
import type { AuthSession, AuthUser } from "@aws-amplifygen3/backend-client-js";
import type { AmplifyBackendConfig } from "$lib/amplify/config";
import {
  AMPLIFY_AUTH_STORAGE_KEY,
  serverAmplifyBackendConfig,
} from "$lib/amplify/config";

interface CookieWriter {
  set(
    name: string,
    value: string,
    options: {
      path: "/";
      sameSite: "lax";
      secure: boolean;
      httpOnly: false;
      maxAge: number;
    },
  ): void;
}

export interface AmplifyRequestEvent {
  platform?: App.Platform;
  request: Request;
  url: URL;
  cookies: CookieWriter;
}

export interface ServerVerifiedAmplifyIdentity {
  issuer: string;
  subject: string;
  email: string;
  displayName: string;
  emailVerified: true;
}

type ServerAuthFactory = typeof createServerAuth;

export async function readVerifiedAmplifyIdentity(
  event: AmplifyRequestEvent,
  config: AmplifyBackendConfig | null = serverAmplifyBackendConfig(
    event.platform,
  ),
  fetcher: typeof fetch = globalThis.fetch,
  serverAuthFactory: ServerAuthFactory = createServerAuth,
): Promise<ServerVerifiedAmplifyIdentity | null> {
  if (!config) return null;

  try {
    const auth = serverAuthFactory({
      baseUrl: `${config.url}/auth`,
      publishableKey: config.publishableKey,
      cookies: event.request.headers,
      storageKey: AMPLIFY_AUTH_STORAGE_KEY,
      secureCookies: event.url.protocol === "https:",
      fetch: fetcher,
      setCookies: (cookies: SessionCookie[]) => {
        for (const cookie of cookies) {
          event.cookies.set(cookie.name, cookie.value, cookie.options);
        }
      },
    });
    // getUser() fetches the server-authoritative Better Auth user record. Do not
    // derive a bridge identity from the client-cached JWT/session user object.
    const { data, error } = await auth.getUser();
    const user = data.user;
    if (error || !user || user.emailVerified !== true) return null;

    const subject = normalizeIdentitySubject(user.id);
    const email = normalizeVerifiedEmail(user.email);
    if (!subject || !email) return null;
    const candidateName =
      user.name?.trim() || email.split("@", 1)[0] || "Gita reader";
    const displayName =
      Array.from(candidateName).slice(0, 80).join("") || "Gita reader";
    return {
      issuer: config.url,
      subject,
      email,
      displayName,
      emailVerified: true,
    };
  } catch {
    return null;
  }
}

function normalizeIdentitySubject(value: string): string | null {
  const subject = value.trim();
  if (
    !subject ||
    new TextEncoder().encode(subject).byteLength > 512 ||
    /[\u0000-\u001f\u007f]/u.test(subject)
  ) {
    return null;
  }
  return subject;
}

function normalizeVerifiedEmail(value: AuthUser["email"]): string | null {
  const email = value?.trim().toLowerCase();
  const [localPart, domain, ...extraParts] = email?.split("@") ?? [];
  if (
    !email ||
    new TextEncoder().encode(email).byteLength > 254 ||
    /[\r\n\u0000\s<>]/u.test(email) ||
    !localPart ||
    !domain ||
    extraParts.length > 0 ||
    !domain.includes(".") ||
    domain.startsWith(".") ||
    domain.endsWith(".")
  ) {
    return null;
  }
  return email;
}

export async function readAmplifySession(
  event: AmplifyRequestEvent,
  config: AmplifyBackendConfig | null = serverAmplifyBackendConfig(
    event.platform,
  ),
  fetcher: typeof fetch = globalThis.fetch,
): Promise<AuthSession | null> {
  if (!config) return null;

  try {
    const auth = createServerAuth({
      baseUrl: `${config.url}/auth`,
      publishableKey: config.publishableKey,
      cookies: event.request.headers,
      storageKey: AMPLIFY_AUTH_STORAGE_KEY,
      secureCookies: event.url.protocol === "https:",
      fetch: fetcher,
      setCookies: (cookies: SessionCookie[]) => {
        for (const cookie of cookies) {
          event.cookies.set(cookie.name, cookie.value, cookie.options);
        }
      },
    });
    const { data, error } = await auth.getSession();
    return error ? null : data.session;
  } catch {
    // Community remains readable when the optional Amplify service is not online.
    // Never expose upstream auth responses or credentials to page data/logs.
    return null;
  }
}
