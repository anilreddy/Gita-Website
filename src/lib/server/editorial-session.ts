import { runtimeValue, type RuntimeBindings } from "./runtime-env";

const cookieName = "gita_editorial_session";
const lifetimeSeconds = 4 * 60 * 60;
const contextLabel = new TextEncoder().encode("gita-editorial-session-v1");
const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const EDITORIAL_SESSION_COOKIE = cookieName;
export const EDITORIAL_SESSION_MAX_AGE = lifetimeSeconds;

function sessionSecret(bindings?: RuntimeBindings): string | null {
  const secret = runtimeValue("EDITORIAL_SESSION_SECRET", bindings);
  return secret && secret.length >= 32 ? secret : null;
}

export function editorialSessionEnabled(bindings?: RuntimeBindings): boolean {
  return sessionSecret(bindings) !== null;
}

async function encryptionKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(secret));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ]);
}

function encodeBase64URL(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function decodeBase64URL(value: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const binary = atob(padded);
    return Uint8Array.from(binary, (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}

function copyArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

export async function sealEditorialToken(
  token: string,
  bindings?: RuntimeBindings,
): Promise<string> {
  const secret = sessionSecret(bindings);
  if (!secret) throw new Error("Editorial sessions are not configured.");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const expiresAt = Date.now() + lifetimeSeconds * 1000;
  const plaintext = encoder.encode(JSON.stringify({ token, expiresAt }));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: contextLabel },
    await encryptionKey(secret),
    plaintext,
  );
  return `${encodeBase64URL(iv)}.${encodeBase64URL(new Uint8Array(ciphertext))}`;
}

export async function openEditorialToken(
  value: string | undefined,
  bindings?: RuntimeBindings,
): Promise<string | null> {
  const secret = sessionSecret(bindings);
  if (!secret || !value || value.length > 4096) return null;
  const [encodedIV, encodedCiphertext, extra] = value.split(".");
  if (!encodedIV || !encodedCiphertext || extra !== undefined) return null;
  const iv = decodeBase64URL(encodedIV);
  const ciphertext = decodeBase64URL(encodedCiphertext);
  if (!iv || iv.length !== 12 || !ciphertext || ciphertext.length < 17)
    return null;
  try {
    const plaintext = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: copyArrayBuffer(iv),
        additionalData: copyArrayBuffer(contextLabel),
      },
      await encryptionKey(secret),
      copyArrayBuffer(ciphertext),
    );
    const payload: unknown = JSON.parse(decoder.decode(plaintext));
    if (!payload || typeof payload !== "object" || Array.isArray(payload))
      return null;
    const record = payload as Record<string, unknown>;
    if (
      typeof record.token !== "string" ||
      record.token.length < 32 ||
      record.token.length > 512
    )
      return null;
    if (typeof record.expiresAt !== "number" || record.expiresAt <= Date.now())
      return null;
    return record.token;
  } catch {
    return null;
  }
}
