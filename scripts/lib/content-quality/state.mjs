import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") {
    const result = {};
    for (const key of Object.keys(value).sort()) {
      result[key] = canonicalize(value[key]);
    }
    return result;
  }
  return value;
}

export function stableStringify(value) {
  return JSON.stringify(canonicalize(value));
}

export function sha256(value) {
  const input = typeof value === "string" ? value : stableStringify(value);
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export async function writeJsonAtomic(path, value, { mode = 0o600 } = {}) {
  const target = resolve(path);
  await mkdir(dirname(target), { recursive: true });
  const temporary = `${target}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, {
      encoding: "utf8",
      mode,
      flag: "wx",
    });
    await rename(temporary, target);
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {});
    throw error;
  }
}

export async function readJsonFile(path, { optional = false } = {}) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (optional && error?.code === "ENOENT") return null;
    throw new Error(
      `Could not read JSON file ${path}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

export function createEmptyQualityState() {
  return {
    schemaVersion: 1,
    updatedAt: null,
    cache: {},
  };
}

export async function loadQualityState(path) {
  const state = await readJsonFile(path, { optional: true });
  if (state == null) return createEmptyQualityState();
  if (
    !state ||
    typeof state !== "object" ||
    state.schemaVersion !== 1 ||
    !state.cache ||
    typeof state.cache !== "object" ||
    Array.isArray(state.cache)
  ) {
    throw new Error(
      "Verification state file has an unsupported or malformed schema; refusing to discard it.",
    );
  }
  return {
    schemaVersion: 1,
    updatedAt: typeof state.updatedAt === "string" ? state.updatedAt : null,
    cache: state.cache,
  };
}

export async function saveQualityState(path, state, updatedAt) {
  const serialized = {
    schemaVersion: 1,
    updatedAt,
    cache: state.cache,
  };
  await writeJsonAtomic(path, serialized);
  return serialized;
}

export function createAgentCacheKey({
  record,
  agentName,
  agentPromptVersion,
  agentDefinition,
  language,
  modelDescriptor,
}) {
  return sha256({
    schemaVersion: 1,
    record,
    agentName,
    agentPromptVersion,
    agentDefinition,
    language,
    modelDescriptor,
  });
}
