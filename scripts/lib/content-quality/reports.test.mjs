import assert from "node:assert/strict";
import test from "node:test";
import { buildQualityDashboardHtml, buildReportFiles } from "./reports.mjs";
import {
  createCorrectionProposals,
  buildCorrectionProposalReport,
} from "./correction-proposals.mjs";
import {
  createFixtureAgentRunner,
  runVerificationPipeline,
} from "./pipeline.mjs";
import { createEmptyQualityState } from "./state.mjs";

const source = {
  devanagari: "धर्मक्षेत्रे कुरुक्षेत्रे समवेता युयुत्सवः",
  roman: "dharmakṣetre kurukṣetre samavetā yuyutsavaḥ",
};
const component = {
  text: "The steady path begins with attentive, thoughtful action.",
  workflowStatus: "draft",
  reviewStatus: "pending",
  isAiAssisted: true,
  reviewer: null,
  reviewedAt: null,
};
const record = {
  id: "verse:en:1.1",
  kind: "verse",
  language: "en",
  chapter: 1,
  verse: 1,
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
  sourceClaims: [
    {
      componentType: "translation",
      sourceReference: "1.1",
      sourceSanskrit: source.devanagari,
      sourceIast: source.roman,
    },
  ],
  duplicateComponents: [],
};
const dataset = {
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
  contentAttribution: { translations: { rightsReviewStatus: "pending" } },
  defaultGenerationLanguages: ["en", "te", "hi"],
};
const pool = {
  describeAgent: () => [{ provider: "fixture", model: "fixed" }],
  configuredProviders: () => ["fixture"],
};

test("report artifacts are valid JSON/Markdown/HTML and retain policy safeguards", async () => {
  const result = await runVerificationPipeline({
    dataset,
    providerPool: pool,
    state: createEmptyQualityState(),
    generatedAt: "2026-12-14T00:00:00.000Z",
    selection: { languages: ["en"] },
    fixtureVersion: "fixture-v1",
    agentRunner: createFixtureAgentRunner(),
  });
  const proposalReport = buildCorrectionProposalReport([], result.generatedAt);
  const files = buildReportFiles(result, proposalReport);
  assert.deepEqual(Object.keys(files).sort(), [
    "agent-disagreements.json",
    "correction-proposals.json",
    "issues.json",
    "language-summary.json",
    "quality-dashboard.html",
    "summary.json",
    "summary.md",
  ]);
  for (const [name, value] of Object.entries(files)) {
    if (name.endsWith(".json"))
      assert.doesNotThrow(() => JSON.parse(JSON.stringify(value)));
    else
      assert.match(
        value,
        /Automated checks only|automated checks passed only/i,
      );
  }
  const serialized = JSON.stringify(files);
  assert.equal(serialized.includes("private-provider-key"), false);
  assert.equal(
    files["summary.json"].providerConfiguration.apiKeysIncluded,
    false,
  );
  assert.equal(files["summary.json"].policy.publicationEligible, false);
  assert.equal(files["summary.json"].policy.humanVerificationClaimed, false);
  assert.equal(files["language-summary.json"].languages.length, 6);
  assert.match(files["summary.md"], /No record is published/);
  assert.equal(files["correction-proposals.json"].policy.autoApplied, false);
  assert.match(files["quality-dashboard.html"], /Automated review only/);
  assert.match(files["quality-dashboard.html"], /no publication approval/i);
  assert.match(files["quality-dashboard.html"], /summary\.json/);
  assert.doesNotMatch(files["quality-dashboard.html"], /<script\b/i);
});

test("the HTML dashboard safely escapes issue evidence and remains static and self-contained", () => {
  const html = buildQualityDashboardHtml(
    {
      generatedAt: "2026-12-14T00:00:00.000Z",
      recordCount: 1,
      issueGroupCount: 1,
      recordStatusCounts: { PASS: 0, REVIEW: 1, FAIL: 0 },
      providerConfiguration: { configuredProviders: [] },
      sourceBundle: { available: false },
    },
    {
      languages: [
        {
          code: "en",
          nativeName: "English",
          script: "Latin",
          verification: { records: 1, PASS: 0, REVIEW: 1, FAIL: 0 },
          contentVerificationEnabled: true,
          humanReviewStatus: "pending",
        },
      ],
    },
    [
      {
        triage: "REVIEW",
        code: "unsafe_html",
        language: "en",
        reference: "1.1",
        affectedRecordCount: 1,
        message: '</td><script>alert("dashboard-xss")</script>',
        evidence: "<img src=x onerror=alert(1)>",
        recommendation: "Use <strong>plain text</strong> only.",
      },
    ],
    [],
    { proposalCount: 0 },
  );

  assert.match(
    html,
    /&lt;script&gt;alert\(&quot;dashboard-xss&quot;\)&lt;\/script&gt;/,
  );
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(
    html,
    /Suggested action: Use &lt;strong&gt;plain text&lt;\/strong&gt; only\./,
  );
  assert.doesNotMatch(html, /<script\b/i);
  assert.doesNotMatch(html, /<img\b/i);
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /default-src 'none'/);
});

test("issues and proposals remain machine-readable and do not embed confidence scores", async () => {
  const fixture = {
    default: {
      adversarial_review: {
        status: "REVIEW",
        findings: [
          {
            code: "minor_wording",
            severity: "minor",
            field: "translation.text",
            evidence: "attentive, thoughtful action",
            recommendation:
              "A reviewer may prefer a slightly more idiomatic expression.",
            suggestedText:
              "The steady path starts with attentive action and reflection.",
            confidence: 0.98,
          },
        ],
      },
    },
  };
  const result = await runVerificationPipeline({
    dataset,
    providerPool: pool,
    state: createEmptyQualityState(),
    generatedAt: "2026-12-14T00:00:00.000Z",
    selection: { languages: ["en"] },
    fixtureVersion: "fixture-v1",
    agentRunner: createFixtureAgentRunner(fixture),
  });
  const proposalResult = createCorrectionProposals(
    result.records,
    result.generatedAt,
  );
  const proposalReport = buildCorrectionProposalReport(
    proposalResult.proposals.flatMap((proposal) => proposal.history),
    result.generatedAt,
  );
  const files = buildReportFiles(result, proposalReport);
  assert.ok(
    files["issues.json"].issues.some((item) => item.code === "minor_wording"),
  );
  assert.equal(proposalReport.proposalCount, 1);
  assert.equal("confidence" in proposalReport.proposals[0], false);
  assert.equal(proposalReport.proposals[0].autoApplied, false);
  assert.equal(files["summary.json"].correctionProposalCount, 1);
});
