import { appendFile, readFile } from "node:fs/promises";
import { getFieldValue } from "./record-fields.mjs";
import { hasTargetScriptText } from "./structural-checks.mjs";
import { sha256, stableStringify } from "./state.mjs";

function createProposalId({
  recordId,
  field,
  beforeHash,
  afterHash,
  agent,
  code,
}) {
  return `proposal-${sha256({ recordId, field, beforeHash, afterHash, agent, code }).slice(0, 24)}`;
}

export function createCorrectionProposals(recordResults, generatedAt) {
  const proposals = [];
  const issues = [];
  for (const result of recordResults) {
    for (const agentResult of Object.values(result.agents ?? {})) {
      for (const finding of agentResult.findings ?? []) {
        if (
          !finding.suggestedText ||
          !finding.field ||
          finding.severity === "info"
        ) {
          continue;
        }
        const before = getFieldValue(result.record, finding.field);
        const after = finding.suggestedText;
        const evidenceStart =
          typeof before === "string" && typeof finding.evidence === "string"
            ? before.indexOf(finding.evidence)
            : -1;
        if (
          evidenceStart < 0 ||
          !finding.evidence.trim() ||
          typeof after !== "string" ||
          !after.trim()
        ) {
          issues.push({
            recordId: result.record.id,
            agent: finding.agent,
            language: result.record.language,
            reference: result.record.reference ?? null,
            code: "correction_proposal_evidence_invalid",
            severity: "review",
            message:
              "Correction proposal was not created because its before-text/evidence relationship is invalid.",
          });
          continue;
        }
        if (!hasTargetScriptText(after, result.record.language)) {
          issues.push({
            recordId: result.record.id,
            agent: finding.agent,
            language: result.record.language,
            reference: result.record.reference ?? null,
            code: "correction_proposal_wrong_script",
            severity: "review",
            field: finding.field,
            message:
              "Correction proposal was not created because the suggested text does not satisfy the registered target-script check.",
          });
          continue;
        }
        if (before === after) continue;
        const beforeHash = sha256(before);
        const afterHash = sha256(after);
        const proposalId = createProposalId({
          recordId: result.record.id,
          field: finding.field,
          beforeHash,
          afterHash,
          agent: finding.agent,
          code: finding.code,
        });
        const proposal = {
          proposalId,
          recordId: result.record.id,
          kind: result.record.kind,
          language: result.record.language,
          reference: result.record.reference ?? null,
          field: finding.field,
          issueCode: finding.code,
          severity: finding.severity,
          agent: finding.agent,
          evidence: {
            exactText: finding.evidence,
            startOffset: evidenceStart,
            beforeSha256: beforeHash,
          },
          before: { text: before, sha256: beforeHash },
          after: { text: after, sha256: afterHash },
          status: "proposed",
          humanReviewStatus: "pending",
          autoApplied: false,
          published: false,
          createdAt: generatedAt,
        };
        const eventId = `event-${sha256({ proposalId, type: "proposal_created" }).slice(0, 24)}`;
        proposal.history = [
          {
            eventId,
            proposalId,
            type: "proposal_created",
            at: generatedAt,
            actor: `agent:${finding.agent}`,
            beforeSha256: beforeHash,
            afterSha256: afterHash,
            autoApplied: false,
            proposalSnapshot: { ...proposal, history: undefined },
          },
        ];
        proposals.push(proposal);
      }
    }
  }
  const unique = new Map();
  for (const proposal of proposals) unique.set(proposal.proposalId, proposal);
  return { proposals: [...unique.values()], issues };
}

function parseLedger(contents, path) {
  if (!contents) return [];
  if (!contents.endsWith("\n")) {
    throw new Error(
      `Correction history ${path} has an incomplete trailing line; refusing to rewrite or truncate it.`,
    );
  }
  const events = [];
  for (const [index, line] of contents.split("\n").entries()) {
    if (!line) continue;
    let value;
    try {
      value = JSON.parse(line);
    } catch {
      throw new Error(
        `Correction history ${path} contains malformed JSON on line ${index + 1}; refusing to overwrite it.`,
      );
    }
    if (
      !value ||
      typeof value !== "object" ||
      typeof value.eventId !== "string" ||
      typeof value.proposalId !== "string" ||
      value.type !== "proposal_created" ||
      !value.proposalSnapshot ||
      typeof value.proposalSnapshot !== "object"
    ) {
      throw new Error(
        `Correction history ${path} has an unsupported event on line ${index + 1}.`,
      );
    }
    events.push(value);
  }
  return events;
}

async function readLedger(path) {
  try {
    return parseLedger(await readFile(path, "utf8"), path);
  } catch (error) {
    if (error?.code === "ENOENT") return [];
    throw error;
  }
}

export async function appendCorrectionHistory(path, proposals) {
  const existing = await readLedger(path);
  const byId = new Map(existing.map((event) => [event.eventId, event]));
  const pending = [];
  const immutableEventValue = (event) => ({
    eventId: event.eventId,
    proposalId: event.proposalId,
    type: event.type,
    actor: event.actor,
    beforeSha256: event.beforeSha256,
    afterSha256: event.afterSha256,
    proposalSnapshot: {
      ...event.proposalSnapshot,
      createdAt: undefined,
    },
  });
  for (const proposal of proposals) {
    for (const event of proposal.history ?? []) {
      const previous = byId.get(event.eventId);
      if (previous) {
        if (
          stableStringify(immutableEventValue(previous)) !==
          stableStringify(immutableEventValue(event))
        ) {
          throw new Error(
            `Correction history event ${event.eventId} conflicts with its immutable prior value.`,
          );
        }
        continue;
      }
      pending.push(event);
      byId.set(event.eventId, event);
    }
  }
  if (pending.length) {
    await appendFile(
      path,
      pending.map((event) => `${JSON.stringify(event)}\n`).join(""),
      { encoding: "utf8", mode: 0o600, flag: "a" },
    );
  }
  return [...existing, ...pending];
}

export function buildCorrectionProposalReport(events, generatedAt) {
  const byProposal = new Map();
  for (const event of events) {
    const previous = byProposal.get(event.proposalId);
    if (!previous) {
      byProposal.set(event.proposalId, {
        ...event.proposalSnapshot,
        history: [event],
      });
      continue;
    }
    previous.history.push(event);
  }
  const proposals = [...byProposal.values()]
    .map((proposal) => ({
      ...proposal,
      history: proposal.history.sort((a, b) => a.at.localeCompare(b.at)),
    }))
    .sort(
      (a, b) =>
        a.createdAt.localeCompare(b.createdAt) ||
        a.proposalId.localeCompare(b.proposalId),
    );
  return {
    schemaVersion: 1,
    generatedAt,
    policy: {
      appendOnlyHistory: true,
      humanReviewRequired: true,
      autoApplied: false,
      published: false,
      beforeAfterHashesRequired: true,
    },
    proposalCount: proposals.length,
    proposals,
  };
}
