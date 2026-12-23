import {
  AI_AGENT_NAMES,
  AGENT_PROMPT_VERSIONS,
  runAIAgent,
} from "./agents.mjs";
import { QUALITY_LANGUAGES, getLanguage } from "./languages.mjs";
import { getLocalizedFields, hasReviewableText } from "./record-fields.mjs";
import {
  getDeterministicDatasetIssues,
  runSourceIntegrityCheck,
  validateRecordStructure,
} from "./structural-checks.mjs";
import { createAgentCacheKey, sha256 } from "./state.mjs";

const TRIAGE_ORDER = { FAIL: 0, REVIEW: 1, PASS: 2 };
const VALID_AI_STATUSES = new Set(["PASS", "REVIEW"]);
const DEFAULT_BATCH_SIZE = 20;
const DEFAULT_CONCURRENCY = 2;

function nowIso(value) {
  const date = value instanceof Date ? value : new Date(value ?? Date.now());
  if (!Number.isFinite(date.getTime()))
    throw new TypeError("Pipeline clock must be a valid date.");
  return date.toISOString();
}

function makeNotRunResult(agent, reason) {
  return {
    agent,
    status: "NOT_RUN",
    findings: [],
    issues: [],
    notRunReason: reason,
    provider: null,
    model: null,
    attempts: 0,
    fallbackFailures: [],
    cacheHit: false,
  };
}

function normalizeAgentResult(agent, result) {
  if (!result || typeof result !== "object") {
    return {
      agent,
      status: "REVIEW",
      findings: [],
      issues: [
        {
          code: "invalid_agent_result",
          severity: "review",
          message: "Agent returned an invalid result object.",
        },
      ],
      provider: null,
      model: null,
      attempts: 0,
      fallbackFailures: [],
    };
  }
  const status = VALID_AI_STATUSES.has(result.status)
    ? result.status
    : "REVIEW";
  const issues = Array.isArray(result.issues) ? [...result.issues] : [];
  if (result.status !== status) {
    issues.push({
      code: "unsupported_agent_status",
      severity: "review",
      message:
        "AI agent status cannot override deterministic triage; result was downgraded to REVIEW.",
    });
  }
  const findings = Array.isArray(result.findings)
    ? result.findings.filter((finding) => finding && finding.agent === agent)
    : [];
  return {
    agent,
    status,
    findings,
    issues,
    provider: typeof result.provider === "string" ? result.provider : null,
    model: typeof result.model === "string" ? result.model : null,
    attempts: Number.isInteger(result.attempts) ? result.attempts : 0,
    requestId: typeof result.requestId === "string" ? result.requestId : null,
    fallbackFailures: Array.isArray(result.fallbackFailures)
      ? result.fallbackFailures.map((failure) => ({
          provider: failure?.provider ?? null,
          kind: failure?.kind ?? "unavailable",
          statusCode: Number.isInteger(failure?.statusCode)
            ? failure.statusCode
            : null,
        }))
      : [],
    cacheHit: Boolean(result.cacheHit),
  };
}

function getModelDescriptor(
  agentName,
  languageCode,
  providerPool,
  fixtureVersion,
) {
  if (fixtureVersion) return [{ provider: "fixture", model: fixtureVersion }];
  if (!providerPool) return [];
  return providerPool.describeAgent(agentName, languageCode);
}

function createCacheKey(record, agentName, providerPool, fixtureVersion) {
  const language = getLanguage(record.language);
  return createAgentCacheKey({
    record,
    agentName,
    agentPromptVersion: AGENT_PROMPT_VERSIONS[agentName],
    agentDefinition: {
      version: AGENT_PROMPT_VERSIONS[agentName],
    },
    language,
    modelDescriptor: getModelDescriptor(
      agentName,
      record.language,
      providerPool,
      fixtureVersion,
    ),
  });
}

function recordMatches(record, selection) {
  if (selection.languages?.size && !selection.languages.has(record.language))
    return false;
  if (selection.reference && record.reference !== selection.reference)
    return false;
  if (selection.recordId && record.id !== selection.recordId) return false;
  if (selection.kind && record.kind !== selection.kind) return false;
  return hasReviewableText(record);
}

function runTriage({ sourceIntegrity, structure, agents }) {
  if (
    (sourceIntegrity.applicable !== false &&
      sourceIntegrity.status === "FAIL") ||
    structure.status === "FAIL"
  )
    return "FAIL";
  if (
    (sourceIntegrity.applicable !== false &&
      sourceIntegrity.status === "REVIEW") ||
    structure.status === "REVIEW"
  )
    return "REVIEW";
  if (AI_AGENT_NAMES.some((agent) => agents[agent]?.status !== "PASS"))
    return "REVIEW";
  return "PASS";
}

function toIssue(record, agent, problem) {
  const severity = problem.severity ?? "review";
  const triage =
    severity === "error" ? "FAIL" : severity === "info" ? "PASS" : "REVIEW";
  return {
    recordId: record?.id ?? null,
    kind: record?.kind ?? problem.kind ?? null,
    language: record?.language ?? problem.language ?? null,
    reference: record?.reference ?? null,
    affectedRecordCount:
      problem.affectedRecordCount ?? (record ? 1 : undefined),
    agent,
    code: problem.code ?? "unspecified_issue",
    severity,
    triage,
    field: problem.field ?? null,
    evidence: problem.evidence ?? null,
    evidenceStart: Number.isInteger(problem.evidenceStart)
      ? problem.evidenceStart
      : null,
    message:
      problem.message ??
      problem.recommendation ??
      "No explanation was supplied.",
    recommendation: problem.recommendation ?? null,
    suggestedCorrectionPresent: typeof problem.suggestedText === "string",
  };
}

function issueGroupKey(issue) {
  return sha256({
    language: issue.language,
    kind: issue.kind,
    agent: issue.agent,
    code: issue.code,
    severity: issue.severity,
    field: issue.field,
    evidence: issue.evidence,
    message: issue.message,
    recommendation: issue.recommendation,
  });
}

function collectIssues(dataset, recordResults) {
  const gathered = getDeterministicDatasetIssues(dataset).map((problem) =>
    toIssue(null, problem.agent, problem),
  );
  const unconfigured = new Map();
  for (const result of recordResults) {
    for (const problem of result.structure.issues) {
      gathered.push(toIssue(result.record, "deterministic_structure", problem));
    }
    for (const problem of result.sourceIntegrity.issues) {
      if (problem.code === "source_bundle_unavailable") continue;
      gathered.push(toIssue(result.record, "source_integrity", problem));
    }
    for (const agent of AI_AGENT_NAMES) {
      const agentResult = result.agents[agent];
      if (!agentResult) continue;
      if (agentResult.status === "NOT_RUN") {
        if (agentResult.notRunReason === "provider_not_configured") {
          const key = `${agent}:${result.record.language}`;
          unconfigured.set(key, (unconfigured.get(key) ?? 0) + 1);
        }
        continue;
      }
      for (const finding of agentResult.findings) {
        gathered.push(toIssue(result.record, agent, finding));
      }
      for (const problem of agentResult.issues ?? []) {
        gathered.push(toIssue(result.record, agent, problem));
      }
    }
  }
  for (const [key, affectedRecordCount] of unconfigured) {
    const [agent, language] = key.split(":");
    gathered.push({
      recordId: null,
      kind: null,
      language,
      reference: null,
      agent,
      code: "provider_not_configured",
      severity: "review",
      triage: "REVIEW",
      field: null,
      evidence: null,
      evidenceStart: null,
      message:
        "No provider/model configuration is available for this agent and language; affected records remain unreviewed by that agent.",
      recommendation:
        "Configure a supported provider and language-specific model, then resume the cached verification run.",
      affectedRecordCount,
    });
  }

  const grouped = new Map();
  for (const issue of gathered) {
    const key = issueGroupKey(issue);
    if (!grouped.has(key)) {
      grouped.set(key, {
        ...issue,
        affectedRecordCount:
          issue.affectedRecordCount ?? (issue.recordId ? 1 : 0),
        recordIds: issue.recordId ? [issue.recordId] : [],
        references: issue.reference ? [issue.reference] : [],
      });
      continue;
    }
    const previous = grouped.get(key);
    if (issue.recordId) {
      previous.affectedRecordCount += 1;
      if (previous.recordIds.length < 100)
        previous.recordIds.push(issue.recordId);
    }
    if (issue.reference && previous.references.length < 100) {
      previous.references.push(issue.reference);
    }
  }
  return [...grouped.values()].sort(
    (a, b) =>
      TRIAGE_ORDER[a.triage] - TRIAGE_ORDER[b.triage] ||
      String(a.language ?? "").localeCompare(String(b.language ?? "")) ||
      String(a.reference ?? "").localeCompare(String(b.reference ?? "")) ||
      a.code.localeCompare(b.code),
  );
}

function createDisagreementReport(recordResults) {
  const disagreements = [];
  for (const result of recordResults) {
    const completed = AI_AGENT_NAMES.map(
      (agent) => result.agents[agent],
    ).filter(
      (agentResult) =>
        agentResult &&
        (agentResult.status === "PASS" ||
          (agentResult.status === "REVIEW" && agentResult.findings.length > 0)),
    );
    const aiStatuses = new Set(completed.map(({ status }) => status));
    const hasDeterministicFailure =
      result.structure.status === "FAIL" ||
      result.sourceIntegrity.status === "FAIL";
    if (aiStatuses.size > 1) {
      disagreements.push({
        recordId: result.record.id,
        kind: result.record.kind,
        language: result.record.language,
        reference: result.record.reference ?? null,
        disagreementType: "independent_agent_triage",
        agents: Object.fromEntries(
          completed.map(({ agent, status }) => [agent, status]),
        ),
        issueCodes: [
          ...new Set(
            completed.flatMap(({ findings }) =>
              findings.map(({ code }) => code),
            ),
          ),
        ],
        resolution:
          "Do not resolve by voting. Keep in REVIEW until evidence-based editorial resolution.",
      });
    }
    if (
      hasDeterministicFailure &&
      completed.some(({ status }) => status === "PASS")
    ) {
      disagreements.push({
        recordId: result.record.id,
        kind: result.record.kind,
        language: result.record.language,
        reference: result.record.reference ?? null,
        disagreementType: "deterministic_gate_vs_ai_pass",
        deterministicStatus:
          result.structure.status === "FAIL"
            ? "FAIL"
            : result.sourceIntegrity.status,
        aiPassAgents: completed
          .filter(({ status }) => status === "PASS")
          .map(({ agent }) => agent),
        resolution:
          "Deterministic structural/source-integrity failures are authoritative; AI PASS cannot override them.",
      });
    }
  }
  return disagreements;
}

function makeSummary(
  dataset,
  recordResults,
  selectedRecordIds,
  providerPool,
  options,
) {
  const recordStatusCounts = { PASS: 0, REVIEW: 0, FAIL: 0 };
  const sourceIntegrityCounts = {
    PASS: 0,
    REVIEW: 0,
    FAIL: 0,
    NOT_APPLICABLE: 0,
  };
  const structureCounts = { PASS: 0, REVIEW: 0, FAIL: 0 };
  const agentSummary = Object.fromEntries(
    AI_AGENT_NAMES.map((agent) => [
      agent,
      { PASS: 0, REVIEW: 0, NOT_RUN: 0, cacheHits: 0, findings: 0 },
    ]),
  );
  const byLanguage = Object.fromEntries(
    QUALITY_LANGUAGES.map(({ code }) => [
      code,
      { PASS: 0, REVIEW: 0, FAIL: 0, records: 0 },
    ]),
  );
  for (const result of recordResults) {
    recordStatusCounts[result.status] += 1;
    if (result.sourceIntegrity.applicable === false) {
      sourceIntegrityCounts.NOT_APPLICABLE += 1;
    } else {
      sourceIntegrityCounts[result.sourceIntegrity.status] += 1;
    }
    structureCounts[result.structure.status] += 1;
    if (byLanguage[result.record.language]) {
      byLanguage[result.record.language].records += 1;
      byLanguage[result.record.language][result.status] += 1;
    }
    for (const agent of AI_AGENT_NAMES) {
      const agentResult = result.agents[agent];
      if (!agentResult) continue;
      agentSummary[agent][agentResult.status] += 1;
      if (agentResult.cacheHit) agentSummary[agent].cacheHits += 1;
      agentSummary[agent].findings += agentResult.findings.length;
    }
  }
  const selectedCounts = { PASS: 0, REVIEW: 0, FAIL: 0 };
  for (const result of recordResults) {
    if (selectedRecordIds.has(result.record.id))
      selectedCounts[result.status] += 1;
  }
  const configuredProviders = providerPool
    ? [
        ...new Set(
          AI_AGENT_NAMES.flatMap((agent) =>
            QUALITY_LANGUAGES.flatMap(({ code }) =>
              providerPool.configuredProviders(agent, code),
            ),
          ),
        ),
      ]
    : [];
  return {
    schemaVersion: 1,
    generatedAt: options.generatedAt,
    verificationMethod:
      "deterministic_structure_plus_independent_agent_reviews",
    recordCount: recordResults.length,
    recordStatusCounts,
    sourceIntegrityCounts,
    deterministicStructureCounts: structureCounts,
    selectedRecordCount: selectedRecordIds.size,
    selectedRecordStatusCounts: selectedCounts,
    selectedScope: {
      languages: options.selection.languages
        ? [...options.selection.languages]
        : "all",
      reference: options.selection.reference ?? null,
      recordId: options.selection.recordId ?? null,
      kind: options.selection.kind ?? null,
      limit: options.selection.limit ?? null,
      deterministicOnly: Boolean(options.deterministicOnly),
    },
    agentSummary,
    languages: byLanguage,
    languageCoverage: dataset.languageCoverage,
    dailyQuoteCoverage: dataset.dailyQuoteCoverage,
    contentAttribution: dataset.contentAttribution,
    defaultGenerationLanguages: dataset.defaultGenerationLanguages,
    sourceBundle: {
      available: dataset.sourceBundleAvailable,
      records: dataset.sourceBundleRecordCount,
      sourceIndexIssues: dataset.sourceIndexIssues.length,
    },
    providerConfiguration: {
      configuredProviders,
      fallbackEnabled: true,
      apiKeysIncluded: false,
    },
    cache: {
      enabled: Boolean(options.cacheEnabled),
      resumed: Boolean(options.resume),
      reusedAgentResults: AI_AGENT_NAMES.reduce(
        (sum, agent) => sum + agentSummary[agent].cacheHits,
        0,
      ),
    },
    policy: {
      triage: {
        PASS: "Deterministic checks passed and all configured independent agents returned no actionable findings.",
        REVIEW:
          "Evidence is missing, an agent was not run/failed, or a reviewer must resolve an actionable finding.",
        FAIL: "A deterministic structural or supplied-source-integrity requirement failed.",
      },
      numericConfidenceUsed: false,
      AIConsensusUsed: false,
      sourceIntegrityRequiresPinnedBundle: true,
      humanReviewStatus: "pending",
      publicationEligible: false,
      correctionsApplied: false,
      humanVerificationClaimed: false,
    },
    limitations: [
      "PASS means automated checks passed only; it is not human, scholarly, Sanskrit, or native-speaker verification.",
      "AI-generated judgments are qualitative findings, not calibrated probabilities; agents do not vote or override deterministic gates.",
      "No correction proposal is applied, published, or imported automatically.",
      "A record without the pinned Sanskrit source bundle cannot receive a source-integrity PASS.",
      "No verse concordance is asserted for editorial wisdom drafts; daily quote references remain unverified when the source bundle is absent.",
    ],
  };
}

async function mapWithConcurrency(items, concurrency, mapper) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from(
    { length: Math.min(concurrency, Math.max(1, items.length)) },
    async () => {
      while (true) {
        const index = next;
        next += 1;
        if (index >= items.length) return;
        results[index] = await mapper(items[index], index);
      }
    },
  );
  await Promise.all(workers);
  return results;
}

export async function runVerificationPipeline({
  dataset,
  providerPool = null,
  state = { schemaVersion: 1, updatedAt: null, cache: {} },
  saveState = async () => {},
  generatedAt = new Date(),
  selection = {},
  deterministicOnly = false,
  refresh = false,
  resume = true,
  batchSize = DEFAULT_BATCH_SIZE,
  concurrency = DEFAULT_CONCURRENCY,
  progressIntervalMs = 30_000,
  onProgress = null,
  agentRunner = runAIAgent,
  fixtureVersion = null,
  signal,
} = {}) {
  if (!dataset || !Array.isArray(dataset.records)) {
    throw new TypeError("A built content-quality dataset is required.");
  }
  if (!Number.isInteger(batchSize) || batchSize < 1 || batchSize > 100) {
    throw new TypeError("batchSize must be an integer from 1 to 100.");
  }
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 16) {
    throw new TypeError("concurrency must be an integer from 1 to 16.");
  }
  if (!Number.isInteger(progressIntervalMs) || progressIntervalMs < 5_000 || progressIntervalMs > 300_000) {
    throw new TypeError("progressIntervalMs must be an integer from 5000 to 300000.");
  }
  const reportProgress = (event) => {
    if (typeof onProgress !== "function") return;
    try {
      onProgress({ at: new Date().toISOString(), ...event });
    } catch {
      // Progress output must never interrupt verification.
    }
  };
  if (
    !state ||
    typeof state !== "object" ||
    !state.cache ||
    typeof state.cache !== "object"
  ) {
    throw new TypeError("Verification cache state is malformed.");
  }
  const generatedTime = nowIso(generatedAt);
  const languageSelection =
    selection.languages instanceof Set
      ? selection.languages
      : new Set(selection.languages ?? []);
  const normalizedSelection = {
    languages: languageSelection.size ? languageSelection : null,
    reference: selection.reference ?? null,
    recordId: selection.recordId ?? null,
    kind: selection.kind ?? null,
    limit: Number.isInteger(selection.limit) ? selection.limit : null,
  };
  const scopedRecords = dataset.records.filter((record) =>
    recordMatches(record, normalizedSelection),
  );
  const limitedRecords =
    normalizedSelection.limit && normalizedSelection.limit > 0
      ? scopedRecords.slice(0, normalizedSelection.limit)
      : scopedRecords;
  const selectedRecordIds = new Set(limitedRecords.map(({ id }) => id));
  const duplicateIds = dataset.records
    .map(({ id }) => id)
    .filter((id, index, all) => all.indexOf(id) !== index);
  if (duplicateIds.length) {
    throw new Error(
      `Content-quality dataset contains duplicate record IDs: ${[...new Set(duplicateIds)].slice(0, 5).join(", ")}.`,
    );
  }

  const resultById = new Map();
  for (const record of dataset.records) {
    const sourceIntegrity = runSourceIntegrityCheck(record, dataset);
    const structure = validateRecordStructure(record);
    resultById.set(record.id, {
      record,
      sourceIntegrity,
      structure,
      agents: Object.fromEntries(
        AI_AGENT_NAMES.map((agent) => [
          agent,
          makeNotRunResult(
            agent,
            deterministicOnly
              ? "deterministic_only"
              : selectedRecordIds.has(record.id)
                ? "pending"
                : "not_selected",
          ),
        ]),
      ),
      status: "REVIEW",
      publicationEligible: false,
      humanReviewStatus: "pending",
    });
  }

  let stateChanged = false;
  let completedAgentTasks = 0;
  let cacheHits = 0;
  const totalBatches = Math.ceil(limitedRecords.length / batchSize);
  reportProgress({
    event: "pipeline_started",
    datasetRecords: dataset.records.length,
    selectedRecords: limitedRecords.length,
    plannedAgentChecks: deterministicOnly ? 0 : limitedRecords.length * AI_AGENT_NAMES.length,
    totalBatches,
    batchSize,
    concurrency,
    cacheEntriesAvailable: Object.keys(state.cache).length,
  });
  const recordsToProcess = limitedRecords;
  for (let offset = 0; offset < recordsToProcess.length; offset += batchSize) {
    const batch = recordsToProcess.slice(offset, offset + batchSize);
    const batchNumber = Math.floor(offset / batchSize) + 1;
    const taskDescriptors = [];
    let batchCacheHits = 0;
    reportProgress({ event: "batch_started", batch: batchNumber, totalBatches, recordStart: offset + 1, recordEnd: offset + batch.length, batchRecords: batch.length, completedAgentTasks });
    for (const record of batch) {
      for (const agentName of AI_AGENT_NAMES) {
        if (deterministicOnly) continue;
        const descriptor = getModelDescriptor(
          agentName,
          record.language,
          providerPool,
          fixtureVersion,
        );
        if (!fixtureVersion && descriptor.length === 0) {
          resultById.get(record.id).agents[agentName] = makeNotRunResult(
            agentName,
            "provider_not_configured",
          );
          continue;
        }
        const key = createCacheKey(
          record,
          agentName,
          providerPool,
          fixtureVersion,
        );
        const cached = !refresh && resume ? state.cache[key] : null;
        if (
          cached &&
          cached.agent === agentName &&
          VALID_AI_STATUSES.has(cached.status) &&
          Array.isArray(cached.findings) &&
          Array.isArray(cached.issues)
        ) {
          resultById.get(record.id).agents[agentName] = {
            ...cached,
            cacheHit: true,
          };
          batchCacheHits += 1;
          cacheHits += 1;
          reportProgress({ event: "agent_cache_hit", batch: batchNumber, recordId: record.id, reference: record.reference ?? null, kind: record.kind, language: record.language, agent: agentName, cachedProvider: cached.provider ?? null, cachedModel: cached.model ?? null, completedAgentTasks, cacheHits });
          continue;
        }
        if (cached && !refresh && resume) {
          throw new Error(
            `Malformed cached result for ${agentName}; refusing to overwrite verification state.`,
          );
        }
        taskDescriptors.push({ record, agentName, key });
      }
    }

    reportProgress({ event: "batch_ready", batch: batchNumber, totalBatches, batchRecords: batch.length, queuedAgentTasks: taskDescriptors.length, batchCacheHits, cacheHits, completedAgentTasks, activeConcurrency: Math.min(concurrency, taskDescriptors.length) });
    const completed = await mapWithConcurrency(
      taskDescriptors,
      concurrency,
      async ({ record, agentName, key }) => {
        const startedAt = Date.now();
        const descriptor = getModelDescriptor(agentName, record.language, providerPool, fixtureVersion);
        reportProgress({ event: "agent_started", batch: batchNumber, recordId: record.id, reference: record.reference ?? null, kind: record.kind, language: record.language, agent: agentName, providerRoute: descriptor.map(({ provider, model }) => ({ provider, model })), completedAgentTasks, queuedAgentTasks: taskDescriptors.length });
        let heartbeatCount = 0;
        const heartbeat = setInterval(() => {
          heartbeatCount += 1;
          reportProgress({ event: "agent_still_running", batch: batchNumber, recordId: record.id, reference: record.reference ?? null, kind: record.kind, language: record.language, agent: agentName, elapsedMs: Date.now() - startedAt, heartbeat: heartbeatCount });
        }, progressIntervalMs);
        heartbeat.unref?.();
        let result;
        try {
          result = await agentRunner(agentName, record, { providerPool, signal });
        } catch (error) {
          reportProgress({ event: "agent_threw", batch: batchNumber, recordId: record.id, reference: record.reference ?? null, language: record.language, agent: agentName, elapsedMs: Date.now() - startedAt, errorName: error instanceof Error ? error.name : "UnknownError" });
          throw error;
        } finally {
          clearInterval(heartbeat);
        }
        const normalized = normalizeAgentResult(agentName, result);
        const retryableAgentIssues = new Set([
          "malformed_agent_response",
          "invalid_agent_result",
        ]);
        const shouldCache = !normalized.issues.some((problem) =>
          String(problem.code).startsWith("provider_") ||
          retryableAgentIssues.has(String(problem.code)),
        );
        if (shouldCache) {
          state.cache[key] = { ...normalized, cacheHit: false };
          stateChanged = true;
        }
        resultById.get(record.id).agents[agentName] = normalized;
        completedAgentTasks += 1;
        reportProgress({ event: "agent_completed", batch: batchNumber, recordId: record.id, reference: record.reference ?? null, kind: record.kind, language: record.language, agent: agentName, status: normalized.status, provider: normalized.provider, model: normalized.model, attempts: normalized.attempts, fallbackFailures: normalized.fallbackFailures, findings: normalized.findings.length, issues: normalized.issues.length, elapsedMs: Date.now() - startedAt, completedAgentTasks, totalAgentTasks: taskDescriptors.length, cacheHits });
        return normalized;
      },
    );
    if (taskDescriptors.length) {
      reportProgress({ event: "checkpoint_saving", batch: batchNumber, completedAgentTasks, cachedAgentResults: Object.keys(state.cache).length });
      await saveState(state, generatedTime);
      reportProgress({ event: "checkpoint_saved", batch: batchNumber, completedAgentTasks, cachedAgentResults: Object.keys(state.cache).length });
    }
    reportProgress({ event: "batch_completed", batch: batchNumber, totalBatches, recordsProcessed: batch.length, agentTasksCompleted: completed.length, batchCacheHits, completedAgentTasks, cacheHits, remainingBatches: totalBatches - batchNumber });
    if (completed.some((result) => result.status === "REVIEW")) {
      // Actionable editorial REVIEW results are cacheable; provider and malformed-response failures are retried on resume.
      stateChanged = stateChanged || false;
    }
  }

  reportProgress({ event: "pipeline_agents_finished", completedAgentTasks, cacheHits, cachedAgentResults: Object.keys(state.cache).length });
  const recordResults = [...resultById.values()];
  for (const result of recordResults) {
    result.status = runTriage(result);
  }
  const issues = collectIssues(dataset, recordResults);
  const disagreements = createDisagreementReport(recordResults);
  const summary = makeSummary(
    dataset,
    recordResults,
    selectedRecordIds,
    providerPool,
    {
      generatedAt: generatedTime,
      selection: normalizedSelection,
      deterministicOnly,
      cacheEnabled: true,
      resume,
    },
  );
  reportProgress({ event: "pipeline_completed", recordCount: recordResults.length, selectedRecordCount: selectedRecordIds.size, recordStatusCounts: summary.recordStatusCounts, agentSummary: summary.agentSummary, cacheHits, cachedAgentResults: Object.keys(state.cache).length });
  return {
    summary,
    records: recordResults,
    issues,
    disagreements,
    selectedRecordIds: [...selectedRecordIds],
    state,
    stateChanged,
    generatedAt: generatedTime,
  };
}

export function createFixtureAgentRunner(fixtures = {}) {
  return async (agentName, record) => {
    const recordFixtures = fixtures[record.id] ?? fixtures.default ?? {};
    const agentFixture = recordFixtures[agentName] ?? {
      status: "PASS",
      findings: [],
    };
    return {
      agent: agentName,
      status: agentFixture.status ?? "PASS",
      findings: (agentFixture.findings ?? []).map((finding) => ({
        ...finding,
        agent: agentName,
      })),
      issues: agentFixture.issues ?? [],
      provider: "fixture",
      model: fixtures.model ?? "deterministic-fixture-v1",
      attempts: 1,
      fallbackFailures: [],
    };
  };
}

export function buildAgentCacheKey(
  record,
  agentName,
  providerPool,
  fixtureVersion = null,
) {
  return createCacheKey(record, agentName, providerPool, fixtureVersion);
}

export function recordHasReviewableFields(record) {
  return hasReviewableText(record) && getLocalizedFields(record).length > 0;
}
