import type { RequestHandler } from "@sveltejs/kit";
import { apiInternalURL, serverBindings } from "$lib/server/runtime-env";

const chapterPath = "(?:[1-9]|1[0-8])";
const localePath = "(?:en|te|hi|kn|ta|ml)";
const allowedPath = new RegExp(
  `^(?:health|ready|languages(?:/completeness|/${localePath}/completeness)?|chapters(?:/${chapterPath}(?:/verses(?:/\\d{1,3}/(?:translations(?:/${localePath})?|word-meanings/${localePath}|explanations/${localePath}))?|/translations/${localePath})?)?|verses/${chapterPath}/\\d{1,3}|wisdom/(?:topics(?:/[a-z0-9]+(?:-[a-z0-9]+)*)?|categories(?:/[a-z0-9]+(?:-[a-z0-9]+)*)?)|daily-wisdom|search|content/manifest)$`,
);
const fallbackApiOrigin = "http://127.0.0.1:8080";

export const GET: RequestHandler = async ({ params, url, platform }) => {
  const path = params.path ?? "";
  if (!allowedPath.test(path)) {
    return Response.json(
      { error: { code: "not_found", message: "API route not found." } },
      { status: 404 },
    );
  }

  const configuredOrigin = apiInternalURL(serverBindings(platform));
  const origin = configuredOrigin || (platform ? null : fallbackApiOrigin);
  if (!origin) {
    return Response.json(
      {
        error: {
          code: "upstream_unavailable",
          message: "The content service is not configured.",
        },
      },
      {
        status: 503,
        headers: {
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
        },
      },
    );
  }

  let target: URL;
  try {
    target = new URL(`/api/v1/${path}`, origin);
  } catch {
    return Response.json(
      {
        error: {
          code: "upstream_unavailable",
          message: "The content service is not configured.",
        },
      },
      { status: 503 },
    );
  }
  target.search = url.search;

  try {
    const upstream = await fetch(target, {
      method: "GET",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(5000),
      redirect: "error",
    });
    const headers = new Headers({
      "content-type":
        upstream.headers.get("content-type") ||
        "application/json; charset=utf-8",
      "x-content-type-options": "nosniff",
    });
    const cacheControl = upstream.headers.get("cache-control");
    if (cacheControl) headers.set("cache-control", cacheControl);
    const requestId = upstream.headers.get("x-request-id");
    if (requestId) headers.set("x-request-id", requestId);
    return new Response(upstream.body, { status: upstream.status, headers });
  } catch {
    return Response.json(
      {
        error: {
          code: "upstream_unavailable",
          message: "The content service could not be reached.",
        },
      },
      {
        status: 502,
        headers: {
          "cache-control": "no-store",
          "x-content-type-options": "nosniff",
        },
      },
    );
  }
};
