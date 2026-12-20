import assert from "node:assert/strict";
import test from "node:test";
import {
  createFixtureAgentRunner,
  runVerificationPipeline,
} from "./pipeline.mjs";
import { createEmptyQualityState } from "./state.mjs";

const source = {
  devanagari: "धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः",
  roman: "dharmakṣetre kurukṣetre samavetā yuyutsavaḥ",
};

function makeRecord(
  text = "The steady path begins with attentive, thoughtful action.",
) {
  const component = {
    text,
    workflowStatus: "draft",
    reviewStatus: "pending",
    isAiAssisted: true,
    reviewer: null,
    reviewedAt: null,
  };
  return {
    id: "verse:en:1.1",
    kind: "verse",
    chapter: 1,
    verse: 1,
    language: "en",
    reference: "1.1",
    expectedContentTypes: ["translation"],
    translation: component,
    wordMeanings: null,
    explanation: null,
    components: {
      translation: component,
      word_meaning: null,
      simple_explanation: null,
    },
    sourceText: source.devanagari,
    sourceIast: source.roman,
    sourceTextTrust: "pinned_source_bundle",
    canonicalSourcePresent: true,
    sourceBundleAvailable: true,
    referenceEvidence: "joined_to_supplied_source_bundle",
    sourceReference: "1.1",
    sourceClaims: [
      {
        componentType: "translation",
        sourceReference: "1.1",
        sourceSanskrit: source.devanagari,
        sourceIast: source.roman,
      },
    ],
    duplicateComponents: [],
    inputFiles: ["translations"],
  };
}

function makeDataset(record = makeRecord()) {
  return {
    records: [record],
    verseRecords: [record],
    extraRecords: [],
    invalidRecords: [],
    sourceBundleAvailable: true,
    sourceBundleRecordCount: 700,
    sourceIndexIssues: [],
    languageCoverage: {
      en: {
        totalReferences: 700,
        verificationEnabled: true,
        expectedContentTypes: ["translation"],
        componentCounts: {
          translation: 700,
          word_meaning: 0,
          simple_explanation: 0,
        },
      },
    },
    dailyQuoteCoverage: {},
    contentAttribution: {},
    defaultGenerationLanguages: ["en", "te", "hi"],
  };
}

const fixtureProviderPool = {
  describeAgent: () => [{ provider: "fixture", model: "fixed-fixture" }],
  configuredProviders: () => ["fixture"],
};

const runWithFixture = (options = {}) =>
  runVerificationPipeline({
    dataset: makeDataset(),
    providerPool: fixtureProviderPool,
    state: createEmptyQualityState(),
    generatedAt: "2026-12-14T00:00:00.000Z",
    selection: { languages: new Set(["en"]) },
    fixtureVersion: "deterministic-fixture-v1",
    agentRunner: createFixtureAgentRunner(),
    ...options,
  });


test("progress events expose batch, agent, cache, checkpoint, and completion state", async () => {
  const events = [];
  await runWithFixture({ onProgress: (event) => events.push(event) });
  const names = events.map(({ event }) => event);
  assert.ok(names.includes("pipeline_started"));
  assert.ok(names.includes("batch_started"));
  assert.ok(names.includes("batch_ready"));
  assert.ok(names.includes("agent_started"));
  assert.ok(names.includes("agent_completed"));
  assert.ok(names.includes("checkpoint_saving"));
  assert.ok(names.includes("checkpoint_saved"));
  assert.ok(names.includes("batch_completed"));
  assert.ok(names.includes("pipeline_completed"));
  assert.equal(names.filter((name) => name === "agent_started").length, 4);
  assert.equal(names.filter((name) => name === "agent_completed").length, 4);
  assert.equal(events.find(({ event }) => event === "pipeline_started").plannedAgentChecks, 4);
  assert.equal(events.find(({ event }) => event === "pipeline_completed").cacheHits, 0);
});

test("independent PASS results are triaged as automated PASS, never human verified or publishable", async () => {
  const result = await runWithFixture();
  assert.equal(result.records[0].status, "PASS");
  assert.deepEqual(result.summary.recordStatusCounts, {
    PASS: 1,
    REVIEW: 0,
    FAIL: 0,
  });
  assert.equal(result.records[0].humanReviewStatus, "pending");
  assert.equal(result.records[0].publicationEligible, false);
  assert.equal(result.summary.policy.humanVerificationClaimed, false);
  assert.equal(result.summary.policy.publicationEligible, false);
  assert.equal(result.summary.policy.numericConfidenceUsed, false);
  assert.equal(result.summary.policy.AIConsensusUsed, false);
});

test("a material agent issue causes REVIEW and disagreement is reported without majority voting", async () => {
  const record = makeRecord();
  const runner = createFixtureAgentRunner({
    default: {
      native_language_quality: {
        status: "REVIEW",
        findings: [
          {
            code: "native_style_issue",
            severity: "minor",
            field: "translation.text",
            evidence: "attentive, thoughtful action",
            recommendation: "Consider a more idiomatic phrase for this clause.",
            suggestedText:
              "The steady path begins with careful, thoughtful action.",
          },
        ],
      },
    },
  });
  const result = await runVerificationPipeline({
    dataset: makeDataset(record),
    providerPool: fixtureProviderPool,
    state: createEmptyQualityState(),
    generatedAt: "2026-12-14T00:00:00.000Z",
    selection: { languages: ["en"] },
    fixtureVersion: "deterministic-fixture-v1",
    agentRunner: runner,
  });
  assert.equal(result.records[0].status, "REVIEW");
  assert.equal(result.disagreements.length, 1);
  assert.equal(
    result.disagreements[0].disagreementType,
    "independent_agent_triage",
  );
  assert.match(result.disagreements[0].resolution, /Do not resolve by voting/);
  assert.ok(result.issues.some((item) => item.code === "native_style_issue"));
});

test("deterministic structural failures remain FAIL even when all AI fixtures pass", async () => {
  const record = makeRecord("short");
  const result = await runVerificationPipeline({
    dataset: makeDataset(record),
    providerPool: fixtureProviderPool,
    state: createEmptyQualityState(),
    generatedAt: "2026-12-14T00:00:00.000Z",
    selection: { languages: ["en"] },
    fixtureVersion: "deterministic-fixture-v1",
    agentRunner: createFixtureAgentRunner(),
  });
  assert.equal(result.records[0].status, "FAIL");
  assert.ok(
    result.disagreements.some(
      (item) => item.disagreementType === "deterministic_gate_vs_ai_pass",
    ),
  );
  assert.ok(
    result.issues.some(
      (item) => item.code === "invalid_text_length" && item.triage === "FAIL",
    ),
  );
});

test("changed text invalidates all agent cache entries; unchanged runs resume without new calls", async () => {
  const state = createEmptyQualityState();
  let calls = 0;
  const runner = async (agent) => {
    calls += 1;
    return {
      agent,
      status: "PASS",
      findings: [],
      issues: [],
      provider: "fixture",
      model: "fixed-fixture",
      attempts: 1,
      fallbackFailures: [],
    };
  };
  const baseOptions = {
    providerPool: fixtureProviderPool,
    state,
    saveState: async () => {},
    generatedAt: "2026-12-14T00:00:00.000Z",
    selection: { languages: ["en"] },
    fixtureVersion: "fixture-v1",
    agentRunner: runner,
  };
  const first = await runVerificationPipeline({
    dataset: makeDataset(),
    ...baseOptions,
  });
  assert.equal(calls, 4);
  assert.equal(Object.keys(state.cache).length, 4);
  assert.equal(first.summary.cache.reusedAgentResults, 0);

  const second = await runVerificationPipeline({
    dataset: makeDataset(),
    ...baseOptions,
  });
  assert.equal(calls, 4);
  assert.equal(second.summary.cache.reusedAgentResults, 4);
  assert.ok(second.records[0].agents.translation_quality.cacheHit);

  const changedRecord = makeRecord(
    "The steady path starts with careful attention and action.",
  );
  const changed = await runVerificationPipeline({
    dataset: makeDataset(changedRecord),
    ...baseOptions,
  });
  assert.equal(calls, 8);
  assert.equal(changed.summary.cache.reusedAgentResults, 0);
  assert.equal(Object.keys(state.cache).length, 8);
});

test("resume can be disabled without discarding prior cache state", async () => {
  const state = createEmptyQualityState();
  let calls = 0;
  const agentRunner = async (agent) => {
    calls += 1;
    return {
      agent,
      status: "PASS",
      findings: [],
      issues: [],
      provider: "fixture",
      model: "v1",
      attempts: 1,
      fallbackFailures: [],
    };
  };
  const options = {
    dataset: makeDataset(),
    providerPool: fixtureProviderPool,
    state,
    generatedAt: "2026-12-14T00:00:00.000Z",
    selection: { languages: ["en"] },
    fixtureVersion: "fixture-v1",
    agentRunner,
  };
  await runVerificationPipeline(options);
  const previousKeys = Object.keys(state.cache);
  await runVerificationPipeline({ ...options, resume: false });
  assert.equal(calls, 8);
  assert.deepEqual(Object.keys(state.cache).sort(), previousKeys.sort());
});

test("transient provider failures are not cached and unconfigured agents stay REVIEW", async () => {
  const state = createEmptyQualityState();
  let failedCalls = 0;
  const runner = async (agent) => {
    if (agent === "translation_quality") {
      failedCalls += 1;
      return {
        agent,
        status: "REVIEW",
        findings: [],
        issues: [
          {
            code: "provider_unavailable",
            severity: "review",
            message: "temporary",
          },
        ],
      };
    }
    return {
      agent,
      status: "PASS",
      findings: [],
      issues: [],
      provider: "fixture",
      model: "v1",
      attempts: 1,
      fallbackFailures: [],
    };
  };
  const options = {
    dataset: makeDataset(),
    providerPool: fixtureProviderPool,
    state,
    generatedAt: "2026-12-14T00:00:00.000Z",
    selection: { languages: ["en"] },
    fixtureVersion: "fixture-v1",
    agentRunner: runner,
  };
  const first = await runVerificationPipeline(options);
  assert.equal(first.records[0].status, "REVIEW");
  await runVerificationPipeline(options);
  assert.equal(failedCalls, 2);
  assert.equal(
    Object.values(state.cache).filter(
      (item) => item.agent === "translation_quality",
    ).length,
    0,
  );

  const noProvider = await runVerificationPipeline({
    dataset: makeDataset(),
    generatedAt: "2026-12-14T00:00:00.000Z",
    selection: { languages: ["en"] },
  });
  assert.equal(noProvider.records[0].status, "REVIEW");
  assert.ok(
    noProvider.issues.some((item) => item.code === "provider_not_configured"),
  );
});

test("malformed agent responses are not cached and are retried on resume", async () => {
  const state = createEmptyQualityState();
  let calls = 0;
  const runner = async (agent) => {
    calls += 1;
    return {
      agent,
      status: "REVIEW",
      findings: [],
      issues: [{
        code: "malformed_agent_response",
        severity: "review",
        message: "Invalid response envelope.",
      }],
      provider: "gemini",
      model: "test-model",
      attempts: 1,
      fallbackFailures: [],
    };
  };
  const options = {
    dataset: makeDataset(),
    providerPool: fixtureProviderPool,
    state,
    generatedAt: "2026-12-14T00:00:00.000Z",
    selection: { languages: ["en"] },
    fixtureVersion: "malformed-cache-test-v1",
    agentRunner: runner,
  };
  await runVerificationPipeline(options);
  assert.equal(calls, 4);
  assert.equal(Object.keys(state.cache).length, 0);
  await runVerificationPipeline(options);
  assert.equal(calls, 8);
  assert.equal(Object.keys(state.cache).length, 0);
});

test("deterministic-only mode performs no AI calls and keeps records unverified", async () => {
  let calls = 0;
  const result = await runVerificationPipeline({
    dataset: makeDataset(),
    generatedAt: "2026-12-14T00:00:00.000Z",
    selection: { languages: ["en"] },
    deterministicOnly: true,
    agentRunner: async () => {
      calls += 1;
      throw new Error("must not run");
    },
  });
  assert.equal(calls, 0);
  assert.equal(result.records[0].status, "REVIEW");
  assert.ok(
    Object.values(result.records[0].agents).every(
      (item) => item.status === "NOT_RUN",
    ),
  );
  assert.equal(result.summary.policy.publicationEligible, false);
});
