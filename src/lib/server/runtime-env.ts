export interface RuntimeBindings {
  API_INTERNAL_URL?: string;
  EDITORIAL_SESSION_SECRET?: string;
  COMMUNITY_IDENTITY_BRIDGE_SECRET?: string;
  allowProcessEnvironment?: boolean;
}

function processValue(
  name:
    | "API_INTERNAL_URL"
    | "EDITORIAL_SESSION_SECRET"
    | "COMMUNITY_IDENTITY_BRIDGE_SECRET",
): string | undefined {
  const runtimeProcess = (
    globalThis as typeof globalThis & {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process;
  const value = runtimeProcess?.env?.[name];
  return typeof value === "string" ? value : undefined;
}

export function runtimeValue(
  name:
    | "API_INTERNAL_URL"
    | "EDITORIAL_SESSION_SECRET"
    | "COMMUNITY_IDENTITY_BRIDGE_SECRET",
  bindings?: RuntimeBindings,
): string | null {
  if (bindings === undefined) return processValue(name)?.trim() || null;
  const value = bindings[name];
  if (typeof value === "string" && value.trim()) return value.trim();
  return bindings.allowProcessEnvironment
    ? processValue(name)?.trim() || null
    : null;
}

export function serverBindings(
  platform: App.Platform | undefined,
): RuntimeBindings | undefined {
  if (!platform) return undefined;
  return {
    ...(platform.env ?? {}),
    allowProcessEnvironment: import.meta.env.DEV,
  };
}

export function apiInternalURL(bindings?: RuntimeBindings): string | null {
  return runtimeValue("API_INTERNAL_URL", bindings);
}
