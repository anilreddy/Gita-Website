#!/usr/bin/env node
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { basename, dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  auditPhase8Content,
  PHASE8_EXPECTED_LOCALES,
} from "./lib/phase8-content-audit.mjs";
import { loadWordMeaningsBundle } from "./lib/word-meanings-bundle.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const valueOptions = new Set([
  "--data-root",
  "--static-root",
  "--source",
  "--word-meanings-bundle",
  "--json-out",
  "--as-of",
]);

function option(name, fallback) {
  const index = args.indexOf(name);
  if (index < 0) return fallback;
  const value = args[index + 1];
  if (!value || value.startsWith("--"))
    throw new Error(`${name} requires a value.`);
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
  let candidate = resolve(path);
  const missingSegments = [];
  while (true) {
    try {
      const existingPath = await realpath(candidate);
      return resolve(existingPath, ...missingSegments.reverse());
    } catch (error) {
      if (error?.code !== "ENOENT" && error?.code !== "ENOTDIR") throw error;
      const parent = dirname(candidate);
      if (parent === candidate) return candidate;
      missingSegments.push(basename(candidate));
      candidate = parent;
    }
  }
}

if (args.includes("--help")) {
  process.stdout.write(
    "Usage: node scripts/audit-phase8-content.mjs [--data-root data] [--static-root static/data] [--source path] [--word-meanings-bundle path] [--json-out path] [--as-of ISO_DATE]\n" +
      "Read-only by default. JSON output must be outside repository/configured content roots and the selected source bundle.\n" +
      "Exit codes: 0 = structurally audited (still pending human review), 1 = structural or input errors, 2 = Sanskrit source bundle missing.\n",
  );
  process.exit(0);
}

let dataRoot;
let staticRoot;
let sourcePath;
let outputPath;
let asOf;
try {
  for (const argument of args) {
    if (argument.startsWith("--") && !valueOptions.has(argument)) {
      throw new Error(`Unknown option: ${argument}`);
    }
  }
  dataRoot = resolve(root, option("--data-root", "data"));
  staticRoot = resolve(root, option("--static-root", "static/data"));
  sourcePath = args.includes("--source")
    ? resolve(root, option("--source", ""))
    : resolve(dataRoot, "scripture/wikisource-700.bundle.json");
  outputPath = args.includes("--json-out")
    ? resolve(root, option("--json-out", ""))
    : null;
  asOf = option("--as-of", new Date().toISOString());
  if (outputPath) {
    const protectedRoots = [
      resolve(root, "data"),
      resolve(root, "static/data"),
      dataRoot,
      staticRoot,
    ];
    const [canonicalOutputPath, canonicalProtectedRoots, canonicalSourcePath] =
      await Promise.all([
        canonicalPath(outputPath),
        Promise.all([...new Set(protectedRoots)].map(canonicalPath)),
        canonicalPath(sourcePath),
      ]);
    if (
      canonicalProtectedRoots.some((protectedRoot) =>
        isWithin(protectedRoot, canonicalOutputPath),
      ) ||
      canonicalOutputPath === canonicalSourcePath
    ) {
      throw new Error(
        "--json-out must not point inside repository or configured content data roots, or overwrite the source input; reports must never overwrite content inputs.",
      );
    }
  }
} catch (error) {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
}

async function readJSON(path, { optional = false } = {}) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if (optional && error?.code === "ENOENT") return null;
    throw new Error(
      `Could not read ${path}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

let revisionManifest;
let sanskritBundle;
let translations;
let explanations;
let dailyQuotes;
let independentWitness;
let wordMeanings;
try {
  const [
    manifest,
    source,
    translationBundle,
    explanationBundle,
    dailyQuoteBundle,
    witness,
    wordMeaningsBundle,
  ] = await Promise.all([
    readJSON(resolve(dataRoot, "scripture/wikisource-revisions.json")),
    readJSON(sourcePath, { optional: true }),
    readJSON(resolve(dataRoot, "translations/drafts.bundle.json")),
    readJSON(resolve(dataRoot, "explanations/drafts.bundle.json")),
    readJSON(resolve(dataRoot, "daily-quotes/drafts.bundle.json")),
    readJSON(resolve(dataRoot, "scripture/independent-witness-template.json"), {
      optional: true,
    }),
    // Word meanings live in the split server-only bundle since the
    // draft-bundle leak fix (data/word-meanings/source.json +
    // chunks/chunk-NNN.json); the old per-locale static files under
    // static/data/word-meanings/ were deleted, and the single 7 MB
    // drafts.bundle.json is not checked in. Split it per locale here so
    // the audit still receives the per-locale bundle objects it expects.
    // --word-meanings-bundle still accepts a single generated bundle file.
    loadWordMeaningsBundle(
      args.includes("--word-meanings-bundle")
        ? resolve(root, option("--word-meanings-bundle", ""))
        : resolve(dataRoot, "word-meanings"),
    ),
  ]);
  revisionManifest = manifest;
  sanskritBundle = source;
  translations = translationBundle;
  explanations = explanationBundle;
  dailyQuotes = dailyQuoteBundle;
  independentWitness = witness;
  wordMeanings = Object.fromEntries(
    PHASE8_EXPECTED_LOCALES.map((language) => [
      language,
      {
        ...wordMeaningsBundle,
        languages: wordMeaningsBundle.languages,
        records: (wordMeaningsBundle.records ?? []).filter(
          (record) => record.language === language,
        ),
      },
    ]),
  );
} catch (error) {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
}

let report;
try {
  report = auditPhase8Content(
    {
      revisionManifest,
      sanskritBundle,
      independentWitness,
      translations,
      explanations,
      dailyQuotes,
      wordMeanings,
    },
    { asOf },
  );
} catch (error) {
  process.stderr.write(
    `${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
}

const json = `${JSON.stringify(report, null, 2)}\n`;
if (outputPath) {
  try {
    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, json, "utf8");
  } catch (error) {
    process.stderr.write(
      `Could not write report ${outputPath}: ${error instanceof Error ? error.message : String(error)}\n`,
    );
    process.exit(1);
  }
}
process.stdout.write(json);
if (report.status === "structural_errors_found") process.exitCode = 1;
if (report.status === "blocked_source_bundle_missing") process.exitCode = 2;
