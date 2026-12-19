import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  appendCorrectionHistory,
  buildCorrectionProposalReport,
  createCorrectionProposals,
} from "./correction-proposals.mjs";

function resultWithSuggestion({
  before = "The steady path begins with attentive, thoughtful action.",
  after = "The steady path begins with careful, thoughtful action.",
  evidence = "attentive, thoughtful action",
} = {}) {
  const record = {
    id: "verse:en:1.1",
    kind: "verse",
    language: "en",
    reference: "1.1",
    translation: { text: before },
  };
  return {
    record,
    agents: {
      native_language_quality: {
        findings: [
          {
            agent: "native_language_quality",
            code: "native_style_issue",
            severity: "minor",
            field: "translation.text",
            evidence,
            evidenceStart: before.indexOf(evidence),
            recommendation:
              "Consider the alternative idiom for clearer contemporary English.",
            suggestedText: after,
          },
        ],
      },
    },
  };
}

async function withTempDirectory(run) {
  const directory = await mkdtemp(join(tmpdir(), "gita-quality-proposals-"));
  try {
    await run(directory);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test("proposals pin evidence and immutable before/after hashes without applying changes", async () => {
  const generatedAt = "2026-12-14T00:00:00.000Z";
  const result = resultWithSuggestion();
  const original = result.record.translation.text;
  const created = createCorrectionProposals([result], generatedAt);
  assert.equal(created.issues.length, 0);
  assert.equal(created.proposals.length, 1);
  const proposal = created.proposals[0];
  assert.equal(proposal.status, "proposed");
  assert.equal(proposal.autoApplied, false);
  assert.equal(proposal.published, false);
  assert.equal(proposal.evidence.exactText, "attentive, thoughtful action");
  assert.equal(
    proposal.evidence.startOffset,
    original.indexOf(proposal.evidence.exactText),
  );
  assert.equal(proposal.before.sha256.length, 64);
  assert.equal(proposal.after.sha256.length, 64);
  assert.notEqual(proposal.before.sha256, proposal.after.sha256);
  assert.equal(result.record.translation.text, original);

  await withTempDirectory(async (directory) => {
    const historyPath = join(directory, "correction-history.jsonl");
    const first = await appendCorrectionHistory(historyPath, created.proposals);
    assert.equal(first.length, 1);
    const firstContents = await readFile(historyPath, "utf8");
    assert.equal(firstContents.endsWith("\n"), true);

    const replay = createCorrectionProposals(
      [result],
      "2026-12-15T00:00:00.000Z",
    );
    const second = await appendCorrectionHistory(historyPath, replay.proposals);
    assert.equal(second.length, 1);
    assert.equal(await readFile(historyPath, "utf8"), firstContents);

    const report = buildCorrectionProposalReport(
      second,
      "2026-12-15T00:00:00.000Z",
    );
    assert.equal(report.proposalCount, 1);
    assert.equal(report.proposals[0].history.length, 1);
    assert.equal(report.policy.autoApplied, false);
    assert.equal(report.proposals[0].before.text, original);
  });
});

test("invalid evidence and wrong-script suggestions do not create correction proposals", () => {
  const invalidEvidence = createCorrectionProposals(
    [resultWithSuggestion({ evidence: "fabricated evidence" })],
    "2026-12-14T00:00:00.000Z",
  );
  assert.equal(invalidEvidence.proposals.length, 0);
  assert.equal(
    invalidEvidence.issues[0].code,
    "correction_proposal_evidence_invalid",
  );

  const wrongScript = createCorrectionProposals(
    [resultWithSuggestion({ after: "ಅಸಂಬದ್ಧ ಕನ್ನಡ ಪಠ್ಯ" })],
    "2026-12-14T00:00:00.000Z",
  );
  assert.equal(wrongScript.proposals.length, 0);
  assert.equal(wrongScript.issues[0].code, "correction_proposal_wrong_script");
});

test("append-only history rejects malformed trailing data and conflicting immutable events", async () => {
  await withTempDirectory(async (directory) => {
    const path = join(directory, "correction-history.jsonl");
    await writeFile(path, "{partial", "utf8");
    await assert.rejects(
      appendCorrectionHistory(
        path,
        createCorrectionProposals(
          [resultWithSuggestion()],
          "2026-12-14T00:00:00.000Z",
        ).proposals,
      ),
      /incomplete trailing line/,
    );
    assert.equal(await readFile(path, "utf8"), "{partial");
  });

  await withTempDirectory(async (directory) => {
    const path = join(directory, "correction-history.jsonl");
    const proposals = createCorrectionProposals(
      [resultWithSuggestion()],
      "2026-12-14T00:00:00.000Z",
    ).proposals;
    const events = await appendCorrectionHistory(path, proposals);
    const conflicting = { ...events[0], afterSha256: "f".repeat(64) };
    await writeFile(path, `${JSON.stringify(conflicting)}\n`, "utf8");
    const before = await readFile(path, "utf8");
    await assert.rejects(
      appendCorrectionHistory(path, proposals),
      /conflicts with its immutable prior value/,
    );
    assert.equal(await readFile(path, "utf8"), before);
  });
});
