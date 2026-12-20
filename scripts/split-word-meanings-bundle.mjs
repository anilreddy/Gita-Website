// Split the single word-meanings draft bundle into small chapter files.
//
// The canonical bundle (data/word-meanings/drafts.bundle.json, ~7 MB) is too
// large to push through the GitHub connector in one call, so the checked-in
// representation is split: one small shared metadata file
// (data/word-meanings/source.json) plus per-chapter/per-language chunk files
// (data/word-meanings/chunks/chunk-NNN.json), each kept small enough to push
// through the connector's create_or_update_file call.
//
// Splitting is lossless: every record is preserved byte-for-byte (as JSON
// values), in chapter/language/verse order, with all gate fields intact.
// Run: node scripts/split-word-meanings-bundle.mjs \
//   --input data/word-meanings/drafts.bundle.json \
//   --output-dir data/word-meanings
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function option(name, fallback) {
  const index = process.argv.indexOf(name);
  return index >= 0 && process.argv[index + 1]
    ? process.argv[index + 1]
    : fallback;
}

// Keep each chunk file small enough to push through the GitHub connector:
// a single --arguments-json value must stay under the OS per-argument limit
// (~131 KiB), and JSON-escaping the file content adds overhead, so cap the
// file itself well below that.
const MAX_CHUNK_BYTES = Number.parseInt(
  option("--max-chunk-bytes", "100000"),
  10,
);

function chunkBytes(obj) {
  return Buffer.byteLength(JSON.stringify(obj), "utf8");
}

export function splitWordMeaningsBundle(bundle) {
  const { records, ...metadata } = bundle;
  const chunks = [];
  for (const chapter of [...new Set(records.map((r) => r.chapter))].sort(
    (a, b) => a - b,
  )) {
    for (const language of ["en", "hi", "te"]) {
      const chapterRecords = records.filter(
        (r) => r.chapter === chapter && r.language === language,
      );
      if (chapterRecords.length === 0) continue;
      let part = 0;
      let current = [];
      for (const record of chapterRecords) {
        const trial = [...current, record];
        const candidate = { chapter, language, records: trial };
        if (
          current.length > 0 &&
          chunkBytes(candidate) > MAX_CHUNK_BYTES
        ) {
          chunks.push({ chapter, language, part, records: current });
          part += 1;
          current = [record];
        } else {
          current = trial;
        }
      }
      if (current.length > 0) {
        chunks.push({ chapter, language, part, records: current });
      }
    }
  }
  return { metadata, chunks };
}

const inputPath = resolve(root, option("--input", ""));
const outputDir = resolve(root, option("--output-dir", "data/word-meanings"));

if (!inputPath || process.argv.includes("--help")) {
  process.stdout.write(
    "Usage: node scripts/split-word-meanings-bundle.mjs --input <bundle.json> [--output-dir data/word-meanings] [--max-chunk-bytes 100000]\n",
  );
  process.exit(process.argv.includes("--help") ? 0 : 1);
}

const bundle = JSON.parse(await readFile(inputPath, "utf8"));
const { metadata, chunks } = splitWordMeaningsBundle(bundle);

await mkdir(resolve(outputDir, "chunks"), { recursive: true });
// Remove stale chunks from a previous split so the directory matches the
// input bundle exactly.
await rm(resolve(outputDir, "chunks"), { recursive: true, force: true });
await mkdir(resolve(outputDir, "chunks"), { recursive: true });

await writeFile(
  resolve(outputDir, "source.json"),
  `${JSON.stringify(metadata)}\n`,
  "utf8",
);
let index = 0;
for (const chunk of chunks) {
  index += 1;
  const name = `chunk-${String(index).padStart(3, "0")}.json`;
  await writeFile(
    resolve(outputDir, "chunks", name),
    `${JSON.stringify(chunk)}\n`,
    "utf8",
  );
}

process.stdout.write(
  `Split ${bundle.records.length} records into ${chunks.length} chunk files ` +
    `(+ source.json) under ${outputDir}\n`,
);
