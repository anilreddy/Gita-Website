#!/usr/bin/env node
import { randomUUID } from "node:crypto";
import {
  access,
  lstat,
  mkdir,
  readFile,
  realpath,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { LANGUAGE_REGISTRY } from "../src/lib/data/language-registry.ts";
import { buildQualityDataset } from "./lib/content-quality/record-builder.mjs";
import {
  appendCorrectionHistory,
  buildCorrectionProposalReport,
  createCorrectionProposals,
} from "./lib/content-quality/correction-proposals.mjs";
import { ProviderPool } from "./lib/content-quality/providers.mjs";
import { buildReportFiles } from "./lib/content-quality/reports.mjs";
import {
  loadQualityState,
  saveQualityState,
  writeJsonAtomic,
} from "./lib/content-quality/state.mjs";
import { resolveLanguageCodes } from "./lib/content-quality/languages.mjs";
import { runVerificationPipeline } from "./lib/content-quality/pipeline.mjs";
import { loadWordMeaningsBundle } from "./lib/word-meanings-bundle.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const VALUE_OPTIONS = new Set([
  "--data-root",
  "--static-root",
  "--source",
  "--translations",
  "--explanations",
  "--daily-quotes",
  "--word-meanings-root",
  "--word-meanings-bundle",
  "--wisdom-drafts",
  "--output-dir",
  "--state-file",
  "--history-file",
  "--as-of",
  "--languages",
  "--reference",
  "--record-id",
  "--kind",
  "--limit",
  "--batch-size",
  "--concurrency",
  "--timeout-ms",
  "--min-interval-ms",
  "--max-attempts",
  "--progress-interval-ms",
  "--provider-order",
]);
const BOOLEAN_OPTIONS = new Set([
  "--deterministic-only",
  "--refresh",
  "--no-resume",
  "--fail-on-fail",
  "--fail-on-review",
]);

function parseArguments(args) {
  const values = new Map();
  const booleans = new Set();
  for (let index = 0; index < args.length; index += 1) {
    const name = args[index];
    if (name === "--help") continue;
    if (BOOLEAN_OPTIONS.has(name)) {
      if (booleans.has(name))
        throw new Error(`Option ${name} was supplied more than once.`);
      booleans.add(name);
      continue;
    }
    if (!VALUE_OPTIONS.has(name)) throw new Error(`Unknown option: ${name}`);
    if (values.has(name))
      throw new Error(`Option ${name} was supplied more than once.`);
    const value = args[index + 1];
    if (!value || value.startsWith("--"))
      throw new Error(`${name} requires a value.`);
    values.set(name, value);
    index += 1;
  }
  return { values, booleans };
}

function option(parsed, name, fallback) {
  return parsed.values.get(name) ?? fallback;
}

function numericOption(parsed, name, fallback, min, max) {
  const value = Number(option(parsed, name, String(fallback)));
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer from ${min} to ${max}.`);
  }
  return value;
}

function isWithin(parent, candidate) {
  const pathFromParent = relative(parent, candidate);
  return (
    pathFromParent === "" ||
    (pathFromParent !== ".." &&
      !pathFromParent.startsWith(`..${sep}`) &&
      !pathFromParent.startsWith(sep))
  );
}

async function canonicalPath(path) {
  const candidate = resolve(path);
  try {
    return resolve(await realpath(candidate));
  } catch (error) {
    if (error?.code !== "ENOENT" && error?.code !== "ENOTDIR") throw error;
    const parent = dirname(candidate);
    if (parent === candidate) return candidate;
    return resolve(await canonicalPath(parent), relative(parent, candidate));
  }
}

function parseReference(value) {
  if (!value) return null;
  const match = String(value)
    .trim()
    .match(/^(\d{1,2})\.(\d{1,3})$/);
  if (!match)
    throw new Error("--reference must use chapter.verse form, such as 2.47.");
  return `${Number(match[1])}.${Number(match[2])}`;
}

async function readOptionalJson(path) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw new Error(
      `Could not read ${path}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

async function resolveInputPath(base, value) {
  return resolve(base, value);
}

async function loadWorkspaceDataset(parsed) {
  const dataRoot = await resolveInputPath(
    root,
    option(parsed, "--data-root", "data"),
  );
  const staticRoot = await resolveInputPath(
    root,
    option(parsed, "--static-root", "static/data"),
  );
  const sourcePath = parsed.values.has("--source")
    ? await resolveInputPath(root, option(parsed, "--source", ""))
    : resolve(dataRoot, "scripture/wikisource-700.bundle.json");
  const translationPath = parsed.values.has("--translations")
    ? await resolveInputPath(root, option(parsed, "--translations", ""))
    : resolve(dataRoot, "translations/drafts.bundle.json");
  const explanationPath = parsed.values.has("--explanations")
    ? await resolveInputPath(root, option(parsed, "--explanations", ""))
    : resolve(dataRoot, "explanations/drafts.bundle.json");
  const dailyQuotePath = parsed.values.has("--daily-quotes")
    ? await resolveInputPath(root, option(parsed, "--daily-quotes", ""))
    : resolve(dataRoot, "daily-quotes/drafts.bundle.json");
  const wordMeaningsRoot = parsed.values.has("--word-meanings-root")
    ? await resolveInputPath(root, option(parsed, "--word-meanings-root", ""))
    : resolve(staticRoot, "word-meanings");
  // Word meanings live in the split server-only bundle since the
  // draft-bundle leak fix (data/word-meanings/source.json +
  // chunks/chunk-NNN.json); the old per-locale static files were deleted,
  // and the single 7 MB drafts.bundle.json is not checked in. Prefer the
  // split bundle, split per locale, and fall back to per-locale files only
  // if it is absent. --word-meanings-bundle still accepts a single
  // generated bundle file.
  const wordMeaningsBundlePath = parsed.values.has("--word-meanings-bundle")
    ? await resolveInputPath(root, option(parsed, "--word-meanings-bundle", ""))
    : resolve(dataRoot, "word-meanings");
  const wisdomPath = await resolveInputPath(
    root,
    option(parsed, "--wisdom-drafts", "src/lib/data/wisdom-drafts.ts"),
  );
  const [sourceBundle, translations, explanations, dailyQuotes] =
    await Promise.all([
      readOptionalJson(sourcePath),
      readOptionalJson(translationPath),
      readOptionalJson(explanationPath),
      readOptionalJson(dailyQuotePath),
    ]);
  const wordMeanings = {};
  let wordMeaningsBundle = null;
  try {
    wordMeaningsBundle = await loadWordMeaningsBundle(wordMeaningsBundlePath);
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  if (wordMeaningsBundle && Array.isArray(wordMeaningsBundle.records)) {
    for (const { code } of LANGUAGE_REGISTRY) {
      wordMeanings[code] = {
        ...wordMeaningsBundle,
        records: wordMeaningsBundle.records.filter(
          (record) => record.language === code,
        ),
      };
    }
  } else {
    for (const { code } of LANGUAGE_REGISTRY) {
      const path = resolve(wordMeaningsRoot, `${code}.json`);
      try {
        await access(path);
      } catch (error) {
        if (error?.code === "ENOENT") continue;
        throw error;
      }
      wordMeanings[code] = await readOptionalJson(path);
    }
  }
  let wisdomDrafts = [];
  try {
    await access(wisdomPath);
    const module = await import(pathToFileURL(wisdomPath).href);
    wisdomDrafts = Array.isArray(module.wisdomDrafts)
      ? module.wisdomDrafts
      : [];
  } catch (error) {
    if (error?.code !== "ENOENT") {
      throw new Error(
        `Could not load wisdom drafts: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  const relativePath = (path) => {
    const rel = relative(root, path);
    return rel.startsWith("..") ? path : rel;
  };
  return {
    inputs: {
      sourceBundle,
      translations,
      explanations,
      dailyQuotes,
      wordMeanings,
      wisdomDrafts,
      inputFiles: {
        sourceBundle: relativePath(sourcePath),
        translations: relativePath(translationPath),
        explanations: relativePath(explanationPath),
        dailyQuotes: relativePath(dailyQuotePath),
        wordMeanings: Object.fromEntries(
          Object.keys(wordMeanings).map((code) => [
            code,
            relativePath(resolve(wordMeaningsRoot, `${code}.json`)),
          ]),
        ),
        wisdomDrafts: relativePath(wisdomPath),
      },
    },
    protectedInputs: [
      dataRoot,
      staticRoot,
      sourcePath,
      translationPath,
      explanationPath,
      dailyQuotePath,
      wordMeaningsRoot,
      wisdomPath,
      ...Object.keys(wordMeanings).map((code) =>
        resolve(wordMeaningsRoot, `${code}.json`),
      ),
    ],
  };
}

async function validateOutputPaths({
  outputDir,
  stateFile,
  historyFile,
  protectedInputs,
}) {
  const canonicalRoot = await canonicalPath(root);
  const canonicalOutput = await canonicalPath(outputDir);
  const protectedRoots = [
    resolve(root, "data"),
    resolve(root, "static"),
    resolve(root, "src"),
    resolve(root, "backend"),
    resolve(root, ".github"),
    resolve(root, ".git"),
    resolve(root, "node_modules"),
    resolve(root, ".svelte-kit"),
    resolve(root, "build"),
    resolve(root, "dist"),
    resolve(root, "out"),
    resolve(root, "target"),
    resolve(root, "coverage"),
  ];
  const canonicalProtected = await Promise.all(
    [...protectedRoots, ...protectedInputs].map(canonicalPath),
  );
  if (
    canonicalOutput === canonicalRoot ||
    isWithin(canonicalOutput, canonicalRoot) ||
    canonicalProtected.some(
      (protectedPath) =>
        isWithin(protectedPath, canonicalOutput) ||
        (protectedPath !== canonicalOutput &&
          isWithin(canonicalOutput, protectedPath)),
    )
  ) {
    throw new Error(
      "Report output must not alias, overwrite, or contain repository/content inputs. Use reports/content-quality or a separate temporary output directory.",
    );
  }
  for (const path of [stateFile, historyFile]) {
    const canonical = await canonicalPath(path);
    if (
      canonicalProtected.some((protectedPath) => canonical === protectedPath) ||
      canonicalProtected.some((protectedPath) =>
        isWithin(protectedPath, canonical),
      )
    ) {
      throw new Error(
        `${path} must not overwrite a repository or content input.`,
      );
    }
    try {
      const info = await lstat(path);
      if (info.isSymbolicLink())
        throw new Error(`${path} must not be a symbolic link.`);
      if (info.isDirectory())
        throw new Error(`${path} must be a file, not a directory.`);
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
  const reportFiles = [
    "summary.json",
    "summary.md",
    "quality-dashboard.html",
    "language-summary.json",
    "issues.json",
    "agent-disagreements.json",
    "correction-proposals.json",
  ];
  const reservedPaths = await Promise.all(
    reportFiles.map((name) => canonicalPath(resolve(outputDir, name))),
  );
  const [canonicalState, canonicalHistory] = await Promise.all([
    canonicalPath(stateFile),
    canonicalPath(historyFile),
  ]);
  if (
    canonicalState === canonicalHistory ||
    reservedPaths.includes(canonicalState) ||
    reservedPaths.includes(canonicalHistory)
  ) {
    throw new Error(
      "State, history, and report output paths must be distinct files.",
    );
  }
  for (const name of reportFiles) {
    const path = resolve(outputDir, name);
    try {
      const info = await lstat(path);
      if (info.isSymbolicLink())
        throw new Error(`${path} must not be a symbolic link.`);
      if (info.isDirectory())
        throw new Error(`${path} must be a report file, not a directory.`);
    } catch (error) {
      if (error?.code !== "ENOENT") throw error;
    }
  }
}

async function writeReports(outputDir, reportFiles) {
  await mkdir(outputDir, { recursive: true });
  for (const [name, value] of Object.entries(reportFiles)) {
    const path = resolve(outputDir, name);
    if (typeof value === "string") {
      const temporary = `${path}.${process.pid}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary, value, {
          encoding: "utf8",
          mode: 0o600,
          flag: "wx",
        });
        await rename(temporary, path);
      } catch (error) {
        await rm(temporary, { force: true }).catch(() => {});
        throw error;
      }
    } else {
      await writeJsonAtomic(path, value);
    }
  }
}

function printHelp() {
  process.stdout.write(
    [
      "Usage: node scripts/verify-content-quality.mjs [options]",
      "",
      "Audits existing draft content only. It never edits or publishes scripture/content records.",
      "AI reviews run only when compatible provider keys and models are configured; use --deterministic-only for zero API calls.",
      "",
      "Scope:",
      "  --languages all|default|en,te,...    Languages to send to AI agents (default: all registry codes)",
      "  --reference 2.47                     Restrict AI reviews to one verse reference",
      "  --record-id ID                      Restrict AI reviews to one record ID",
      "  --kind verse|daily_quote|wisdom_draft Restrict AI reviews by record kind",
      "  --limit N                           Maximum selected records for AI review (default: 0 = unlimited)",
      "  --deterministic-only                Do not call providers",
      "",
      "Execution:",
      "  --batch-size N                      Checkpoint batch size (default: 20)",
      "  --concurrency N                     Concurrent agent calls (default: 2)",
      "  --provider-order names              gemini,nvidia,openai-compatible (or any ordered subset)",
      "  --timeout-ms N                      Provider request timeout (default: 45000)",
      "  --min-interval-ms N                  Per-provider rate interval (default: 1000)",
      "  --max-attempts N                    Retry count (default: 3; maximum 5)",
      "  --progress-interval-ms N             Active-agent heartbeat interval (default: 30000)",
      "  --refresh                           Bypass cached AI results but retain append-only correction history",
      "  --no-resume                         Do not reuse cache entries in this run (prior state is preserved)",
      "  --fail-on-fail                      Exit 3 if any record triages FAIL",
      "  --fail-on-review                    Exit 3 if any record triages REVIEW or FAIL",
      "",
      "Inputs/outputs:",
      "  --source PATH                       Optional pinned Sanskrit bundle (missing source is reported as REVIEW)",
      "  --data-root PATH                    Default: data",
      "  --static-root PATH                  Default: static/data",
      "  --output-dir PATH                   Default: reports/content-quality",
      "  --state-file PATH                   Default: <output-dir>/state.json",
      "  --history-file PATH                 Default: <output-dir>/correction-history.jsonl",
      "  --as-of ISO_DATE                    Fixed report clock for reproducible fixtures",
      "",
      "The reports include quality-dashboard.html, summary.json/summary.md, language-summary.json, issues.json, agent-disagreements.json, and correction-proposals.json.",
    ].join("\n") + "\n",
  );
}

const argv = process.argv.slice(2);
if (argv.includes("--help")) {
  printHelp();
  process.exit(0);
}

let parsed;
try {
  parsed = parseArguments(argv);
} catch (error) {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
}

try {
  const languages = resolveLanguageCodes(option(parsed, "--languages", "all"), {
    mode: "verification",
  });
  const reference = parseReference(option(parsed, "--reference", ""));
  const recordId = option(parsed, "--record-id", "").trim() || null;
  const kind = option(parsed, "--kind", "").trim() || null;
  if (
    kind &&
    !["verse", "daily_quote", "wisdom_draft", "invalid_input"].includes(kind)
  ) {
    throw new Error(
      "--kind must be verse, daily_quote, wisdom_draft, or invalid_input.",
    );
  }
  const limit = numericOption(parsed, "--limit", 0, 0, 100_000);
  const batchSize = numericOption(parsed, "--batch-size", 20, 1, 100);
  const concurrency = numericOption(parsed, "--concurrency", 2, 1, 16);
  const timeoutMs = numericOption(
    parsed,
    "--timeout-ms",
    45_000,
    1000,
    180_000,
  );
  const minIntervalMs = numericOption(
    parsed,
    "--min-interval-ms",
    1000,
    0,
    120_000,
  );
  const maxAttempts = numericOption(parsed, "--max-attempts", 3, 1, 5);
  const progressIntervalMs = numericOption(
    parsed,
    "--progress-interval-ms",
    30_000,
    5_000,
    300_000,
  );
  const generatedAt = option(parsed, "--as-of", new Date().toISOString());
  if (!Number.isFinite(Date.parse(generatedAt)))
    throw new Error("--as-of must be a valid ISO date/time.");

  if (parsed.values.has("--provider-order")) {
    process.env.CONTENT_QUALITY_PROVIDER_ORDER = option(
      parsed,
      "--provider-order",
      "",
    );
  }
  process.env.CONTENT_QUALITY_TIMEOUT_MS = String(timeoutMs);
  process.env.CONTENT_QUALITY_MIN_INTERVAL_MS = String(minIntervalMs);
  process.env.CONTENT_QUALITY_MAX_ATTEMPTS = String(maxAttempts);

  const outputDir = resolve(
    root,
    option(parsed, "--output-dir", "reports/content-quality"),
  );
  const stateFile = resolve(
    root,
    option(
      parsed,
      "--state-file",
      relative(root, resolve(outputDir, "state.json")),
    ),
  );
  const historyFile = resolve(
    root,
    option(
      parsed,
      "--history-file",
      relative(root, resolve(outputDir, "correction-history.jsonl")),
    ),
  );
  const { inputs, protectedInputs } = await loadWorkspaceDataset(parsed);
  await validateOutputPaths({
    outputDir,
    stateFile,
    historyFile,
    protectedInputs,
  });
  await mkdir(outputDir, { recursive: true });
  const dataset = buildQualityDataset(inputs);
  const deterministicOnly = parsed.booleans.has("--deterministic-only");
  const providerPool = deterministicOnly
    ? null
    : ProviderPool.fromEnvironment(process.env);
  const resume = !parsed.booleans.has("--no-resume");
  const state = await loadQualityState(stateFile);
  const logProgress = (event) => {
    process.stdout.write(`[content-quality] ${JSON.stringify(event)}\n`);
  };
  logProgress({
    event: "run_started",
    at: new Date().toISOString(),
    datasetRecords: dataset.records.length,
    selectedRecords: dataset.records.filter((record) =>
      languages.includes(record.language) &&
      (!reference || record.reference === reference) &&
      (!recordId || record.id === recordId) &&
      (!kind || record.kind === kind),
    ).length,
    languages,
    batchSize,
    concurrency,
    progressIntervalMs,
    resume,
    refresh: parsed.booleans.has("--refresh"),
    cachedAgentResults: Object.keys(state.cache ?? {}).length,
    configuredProviders: providerPool
      ? providerPool.configuredProviders()
      : [],
  });
  const result = await runVerificationPipeline({
    dataset,
    providerPool,
    state,
    saveState: async (currentState, updatedAt) => {
      await saveQualityState(stateFile, currentState, updatedAt);
    },
    generatedAt,
    selection: {
      languages: new Set(languages),
      reference,
      recordId,
      kind,
      limit,
    },
    deterministicOnly,
    refresh: parsed.booleans.has("--refresh"),
    resume,
    batchSize,
    concurrency,
    progressIntervalMs,
    onProgress: logProgress,
  });

  const correctionResult = createCorrectionProposals(
    result.records,
    result.generatedAt,
  );
  for (const problem of correctionResult.issues) {
    result.issues.push({
      ...problem,
      triage: "REVIEW",
      field: problem.field ?? null,
      affectedRecordCount: 1,
      recordIds: [problem.recordId],
      references: problem.reference ? [problem.reference] : [],
    });
  }
  const historyEvents = await appendCorrectionHistory(
    historyFile,
    correctionResult.proposals,
  );
  const proposalReport = buildCorrectionProposalReport(
    historyEvents,
    result.generatedAt,
  );
  const reports = buildReportFiles(result, proposalReport);
  await writeReports(outputDir, reports);

  const finalSummary = {
    generatedAt: result.generatedAt,
    recordCount: result.summary.recordCount,
    recordStatusCounts: result.summary.recordStatusCounts,
    selectedRecordCount: result.summary.selectedRecordCount,
    selectedRecordStatusCounts: result.summary.selectedRecordStatusCounts,
    issueGroups: result.issues.length,
    disagreementCount: result.disagreements.length,
    correctionProposalCount: proposalReport.proposalCount,
    configuredProviders:
      result.summary.providerConfiguration.configuredProviders,
    reports: relative(root, outputDir).startsWith("..")
      ? outputDir
      : relative(root, outputDir) || outputDir,
    publicationEligible: false,
    humanVerificationClaimed: false,
  };
  logProgress({ event: "reports_written", at: new Date().toISOString(), reportFiles: Object.keys(reports), outputDir: finalSummary.reports });
  process.stdout.write(`${JSON.stringify(finalSummary, null, 2)}\n`);

  if (
    parsed.booleans.has("--fail-on-review") &&
    (result.summary.recordStatusCounts.REVIEW > 0 ||
      result.summary.recordStatusCounts.FAIL > 0)
  ) {
    process.exitCode = 3;
  } else if (
    parsed.booleans.has("--fail-on-fail") &&
    result.summary.recordStatusCounts.FAIL > 0
  ) {
    process.exitCode = 3;
  }
} catch (error) {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
}
