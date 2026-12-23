#!/usr/bin/env node
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { recoverCanonicalSanskritBundle } from "./lib/content-quality/canonical-source.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
let output = "data/scripture/wikisource-700.bundle.json";
let force = false;
for (let index = 0; index < args.length; index += 1) {
  if (args[index] === "--output") {
    output = args[index + 1];
    if (!output || output.startsWith("--")) throw new Error("--output requires a path.");
    index += 1;
  } else if (args[index] === "--force") {
    force = true;
  } else if (args[index] !== "--help") {
    throw new Error("Unknown option: " + args[index]);
  }
}
if (args.includes("--help")) {
  process.stdout.write(
    "Usage: node scripts/recover-canonical-sanskrit.mjs [--output PATH] [--force]\n" +
    "Fetches the 700 Sanskrit verses from Sanskrit Wikisource, pins page revisions, " +
    "generates IAST transliteration, and writes a CC BY-SA 4.0 attributed bundle. " +
    "Rights review remains pending.\n",
  );
  process.exit(0);
}
try {
  const bundle = await recoverCanonicalSanskritBundle();
  const path = resolve(root, output);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(bundle, null, 2) + "\n", {
    encoding: "utf8",
    mode: 0o600,
    flag: force ? "w" : "wx",
  });
  process.stdout.write(
    JSON.stringify({
      output: path,
      verses: bundle.verses.length,
      chapters: bundle.source.chapterRevisions.length,
      sourceRevision: bundle.source.sourceRevision,
      sourceLicense: bundle.source.sourceLicense,
      rightsReviewStatus: bundle.source.rightsReviewStatus,
    }, null, 2) + "\n",
  );
} catch (error) {
  process.stderr.write(
    (error instanceof Error ? error.message : String(error)) + "\n",
  );
  process.exit(1);
}
