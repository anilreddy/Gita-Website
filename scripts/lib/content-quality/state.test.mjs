import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  createAgentCacheKey,
  createEmptyQualityState,
  loadQualityState,
  saveQualityState,
  sha256,
  stableStringify,
} from "./state.mjs";

async function withTempDirectory(run) {
  const directory = await mkdtemp(join(tmpdir(), "gita-quality-state-"));
  try {
    await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test("stable hash input ignores object key order and cache keys include language, model, and record content", () => {
  assert.equal(
    stableStringify({ b: 2, a: 1 }),
    stableStringify({ a: 1, b: 2 }),
  );
  assert.equal(sha256({ b: 2, a: 1 }), sha256({ a: 1, b: 2 }));
  const base = {
    record: { id: "verse:en:1.1", text: "first" },
    agentName: "translation_quality",
    agentPromptVersion: "agent-v1",
    agentDefinition: { version: "agent-v1" },
    language: { code: "en", script: "Latin" },
    modelDescriptor: [{ provider: "gemini", model: "model-a" }],
  };
  const key = createAgentCacheKey(base);
  assert.notEqual(
    key,
    createAgentCacheKey({
      ...base,
      record: { id: "verse:en:1.1", text: "changed" },
    }),
  );
  assert.notEqual(
    key,
    createAgentCacheKey({
      ...base,
      modelDescriptor: [{ provider: "gemini", model: "model-b" }],
    }),
  );
  assert.notEqual(
    key,
    createAgentCacheKey({
      ...base,
      language: { code: "en", script: "Latin", criterion: "updated" },
    }),
  );
});

test("JSON state writes atomically and malformed prior state is never silently reset", async () => {
  await withTempDirectory(async (directory) => {
    const path = join(directory, "state.json");
    const state = createEmptyQualityState();
    state.cache["a".repeat(64)] = {
      agent: "translation_quality",
      status: "PASS",
      findings: [],
      issues: [],
    };
    await saveQualityState(path, state, "2026-12-14T00:00:00.000Z");
    const loaded = await loadQualityState(path);
    assert.equal(loaded.updatedAt, "2026-12-14T00:00:00.000Z");
    assert.equal(loaded.cache["a".repeat(64)].status, "PASS");
    assert.deepEqual(JSON.parse(await readFile(path, "utf8")), loaded);

    await writeFile(path, "{broken", "utf8");
    await assert.rejects(loadQualityState(path), /Could not read JSON/);
    assert.equal(await readFile(path, "utf8"), "{broken");
  });
});

test("unsupported state schemas fail closed instead of discarding resumable results", async () => {
  await withTempDirectory(async (directory) => {
    const path = join(directory, "state.json");
    await writeFile(
      path,
      JSON.stringify({ schemaVersion: 99, cache: {} }),
      "utf8",
    );
    await assert.rejects(
      loadQualityState(path),
      /unsupported or malformed schema/,
    );
    assert.deepEqual(JSON.parse(await readFile(path, "utf8")), {
      schemaVersion: 99,
      cache: {},
    });
  });
});
