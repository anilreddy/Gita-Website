import type { RequestHandler } from "./$types";
import { serverAmplifyBackendConfig } from "$lib/amplify/config";
import { readVerifiedAmplifyIdentity } from "$lib/server/amplify-auth";
import {
  apiInternalURL,
  runtimeValue,
  serverBindings,
} from "$lib/server/runtime-env";
import { issueAmplifyCommunityAssertion } from "$lib/server/amplify-identity-bridge";
import { isLocale } from "$lib/types/locale";

const bridgePath = "/api/v1/community/auth/amplify/bridge";
const localApiOrigin = "http://127.0.0.1:8080";
const acceptedSetCookieNames = new Set([
  "gita_community_session",
  "gita_community_csrf",
]);

export const POST: RequestHandler = async ({
  cookies,
  fetch,
  getClientAddress,
  platform,
  request,
  url,
}) => {
  const responseHeaders = new Headers({
    "cache-control": "no-store",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
  });
  if (request.headers.get("origin") !== url.origin) {
    return Response.json(
      { error: { code: "same_origin_required" } },
      { status: 403, headers: responseHeaders },
    );
  }
  if (request.body) {
    return Response.json(
      { error: { code: "invalid_request_body" } },
      { status: 400, headers: responseHeaders },
    );
  }

  const locale = request.headers.get("x-community-locale") ?? "en";
  if (!isLocale(locale)) {
    return Response.json(
      { error: { code: "unsupported_language" } },
      { status: 400, headers: responseHeaders },
    );
  }

  const backend = serverAmplifyBackendConfig(platform);
  if (!backend) {
    return Response.json(
      { error: { code: "amplify_auth_unavailable" } },
      { status: 503, headers: responseHeaders },
    );
  }
  const identity = await readVerifiedAmplifyIdentity(
    { platform, request, url, cookies },
    backend,
  );
  if (!identity) {
    return Response.json(
      { error: { code: "verified_amplify_identity_required" } },
      { status: 401, headers: responseHeaders },
    );
  }

  const bindings = serverBindings(platform);
  const secret = runtimeValue("COMMUNITY_IDENTITY_BRIDGE_SECRET", bindings);
  if (!secret || new TextEncoder().encode(secret).byteLength < 32) {
    return Response.json(
      { error: { code: "identity_bridge_unavailable" } },
      { status: 503, headers: responseHeaders },
    );
  }

  const configuredApiOrigin = apiInternalURL(bindings);
  const apiOrigin = configuredApiOrigin || (platform ? null : localApiOrigin);
  if (!apiOrigin) {
    return Response.json(
      { error: { code: "community_api_unavailable" } },
      { status: 503, headers: responseHeaders },
    );
  }

  let target: URL;
  let canonicalSiteOrigin: string;
  try {
    const apiBase = new URL(apiOrigin);
    const allowInsecureDevelopmentTransport =
      import.meta.env.DEV &&
      url.protocol === "http:" &&
      apiBase.protocol === "http:";
    if (
      (!allowInsecureDevelopmentTransport && apiBase.protocol !== "https:") ||
      !apiBase.hostname ||
      apiBase.username ||
      apiBase.password
    ) {
      throw new Error("Invalid API origin");
    }
    target = new URL(bridgePath, apiBase);
    canonicalSiteOrigin = new URL(__SITE_ORIGIN__).origin;
  } catch {
    return Response.json(
      { error: { code: "community_api_unavailable" } },
      { status: 503, headers: responseHeaders },
    );
  }

  let assertion: string;
  try {
    assertion = await issueAmplifyCommunityAssertion(identity, locale, secret);
  } catch {
    return Response.json(
      { error: { code: "identity_bridge_unavailable" } },
      { status: 503, headers: responseHeaders },
    );
  }

  const headers = new Headers({
    accept: "application/json",
    "content-type": "application/json",
    origin: canonicalSiteOrigin,
  });
  const existingCommunityCookie = communitySessionCookie(
    request.headers.get("cookie"),
  );
  if (existingCommunityCookie) headers.set("cookie", existingCommunityCookie);
  try {
    const clientAddress = getClientAddress();
    if (clientAddress) headers.set("x-forwarded-for", clientAddress);
  } catch {
    // Rate limiting falls back to the API connection address when unavailable.
  }

  try {
    const upstream = await fetch(target, {
      method: "POST",
      headers,
      body: JSON.stringify({ assertion }),
      signal: AbortSignal.timeout(8_000),
      redirect: "manual",
    });
    if (upstream.status >= 300 && upstream.status < 400) {
      return Response.json(
        { error: { code: "community_api_unavailable" } },
        { status: 502, headers: responseHeaders },
      );
    }

    const contentType = upstream.headers.get("content-type");
    if (contentType?.toLowerCase().startsWith("application/json")) {
      responseHeaders.set("content-type", contentType);
    }
    const requestId = upstream.headers.get("x-request-id");
    if (requestId) responseHeaders.set("x-request-id", requestId);
    for (const cookie of communitySetCookies(upstream.headers)) {
      responseHeaders.append("set-cookie", cookie);
    }

    return new Response(upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return Response.json(
      { error: { code: "community_api_unavailable" } },
      { status: 502, headers: responseHeaders },
    );
  }
};

function communitySessionCookie(raw: string | null): string {
  if (!raw) return "";
  return raw
    .split(";")
    .map((part) => part.trim())
    .filter((part) => {
      const equals = part.indexOf("=");
      return equals > 0 && part.slice(0, equals) === "gita_community_session";
    })
    .join("; ");
}

function communitySetCookies(headers: Headers): string[] {
  const getSetCookie = (headers as Headers & { getSetCookie?: () => string[] })
    .getSetCookie;
  const values = getSetCookie
    ? getSetCookie.call(headers)
    : (headers.get("set-cookie")?.split(/,(?=\s*[^;,=\s]+=[^;,]*)/u) ?? []);
  return values.filter((cookie) => {
    const equals = cookie.indexOf("=");
    if (equals <= 0) return false;
    return acceptedSetCookieNames.has(cookie.slice(0, equals).trim());
  });
}
