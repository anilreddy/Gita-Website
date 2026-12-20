// Load the split word-meanings draft bundle and return the combined bundle
// object ({ ...metadata, records }) that the audit scripts expect.
//
// The checked-in representation is split (see
// scripts/split-word-meanings-bundle.mjs): data/word-meanings/source.json
// holds the shared metadata and data/word-meanings/chunks/chunk-NNN.json
// hold the records in chapter/language order. A single bundle file path
// (e.g. a freshly generated drafts.bundle.json) is still accepted for
// back-compat: if `path` is a file, it is read as the bundle directly.
import { readdir, readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";

export async function loadWordMeaningsBundle(path) {
  const info = await stat(path);
  if (info.isFile()) {
    return JSON.parse(await readFile(path, "utf8"));
  }
  const metadata = JSON.parse(
    await readFile(resolve(path, "source.json"), "utf8"),
  );
  const names = (await readdir(resolve(path, "chunks")))
    .filter((name) => name.endsWith(".json"))
    .sort();
  const records = [];
  for (const name of names) {
    const chunk = JSON.parse(
      await readFile(resolve(path, "chunks", name), "utf8"),
    );
    records.push(...(chunk.records ?? []));
  }
  return { ...metadata, records };
}
