import sourceFile from "../../../data/word-meanings/source.json";
import {
  CONTENT_AVAILABLE_LOCALES,
  type ContentAvailableLocale,
} from "$lib/types/locale";

/**
 * Server-side provisional gate for word-by-word meanings.
 *
 * Chunks are discovered at build time rather than imported by a hard-coded
 * list. This keeps the module buildable while a split bundle is being
 * assembled, and automatically includes newly committed chunks.
 *
 * IMPORTANT: the bundle is not served at all until every expected record is
 * present. A partial checkout must never look like a complete corpus.
 */
export interface DraftWordMeaningItem {
  wordOrder: number;
  sanskritWord: string;
  transliteration?: string;
  localizedMeaning: string;
  grammaticalNotes?: string;
  contextualNotes?: string;
}

export interface DraftWordMeaning {
  chapter: number;
  verse: number;
  language: ContentAvailableLocale;
  items: DraftWordMeaningItem[];
  sourceReference: string;
  workflowStatus: "draft";
  reviewStatus: "pending";
  isAiAssisted: true;
  status: "provisional";
}

export interface DraftWordMeaningSource {
  editionTitle: string;
  sourceUrl: string;
  sourceLicense: string;
  sourceAttribution: string;
  rightsReviewStatus: string;
}

interface DraftWordMeaningRecord {
  chapter: number;
  verse: number;
  language: string;
  items: DraftWordMeaningItem[];
  sourceReference: string;
  contentOrigin: string;
  workflowStatus: string;
  reviewStatus: string;
  isAiAssisted: boolean;
}

interface WordMeaningChunk {
  chapter: number;
  language: string;
  records: DraftWordMeaningRecord[];
}

const expectedCounts: Record<string, number> = { en: 700, hi: 700, te: 699 };
const expectedTotal = Object.values(expectedCounts).reduce(
  (total, count) => total + count,
  0,
);

const chunkModules = import.meta.glob<WordMeaningChunk>(
  "../../../data/word-meanings/chunks/chunk-*.json",
  { eager: true, import: "default" },
);
const chunks = Object.values(chunkModules);
const bundleSource = (sourceFile as { source: DraftWordMeaningSource }).source;
const records: DraftWordMeaningRecord[] = chunks.flatMap(
  (chunk) => chunk.records ?? [],
);
const supportedLanguages = new Set<string>(CONTENT_AVAILABLE_LOCALES);

const recordCounts: Record<string, number> = {};
for (const record of records) {
  recordCounts[record.language] = (recordCounts[record.language] ?? 0) + 1;
}

const bundleComplete =
  records.length === expectedTotal &&
  Object.entries(expectedCounts).every(
    ([language, count]) => recordCounts[language] === count,
  );

/** Total records currently checked in, by language. */
export function countDraftWordMeaningRecords(): {
  total: number;
  byLanguage: Record<string, number>;
} {
  return { total: records.length, byLanguage: { ...recordCounts } };
}

/** True only when the entire expected en/hi/te snapshot is present. */
export function isDraftWordMeaningBundleComplete(): boolean {
  return bundleComplete;
}

/** The provisional gate: draft + pending review + AI-assisted + gloss origin. */
export function isProvisionalDraftWordMeaningRecord(
  record: Pick<
    DraftWordMeaningRecord,
    "contentOrigin" | "workflowStatus" | "reviewStatus" | "isAiAssisted"
  >,
): boolean {
  return (
    record.contentOrigin === "original_ai_assisted_sanskrit_gloss" &&
    record.workflowStatus === "draft" &&
    record.reviewStatus === "pending" &&
    record.isAiAssisted === true
  );
}

export function getDraftWordMeanings(
  chapter: number,
  verse: number,
  language: string,
): { record: DraftWordMeaning; source: DraftWordMeaningSource } | null {
  // Fail closed: never serve a partial snapshot as if it were the full corpus.
  if (!bundleComplete || !supportedLanguages.has(language)) return null;

  const record = records.find(
    (item) =>
      item.chapter === chapter &&
      item.verse === verse &&
      item.language === language &&
      isProvisionalDraftWordMeaningRecord(item),
  );

  if (!record) return null;

  // Return a whitelisted per-verse slice only; no generation metadata,
  // source Sanskrit/IAST, or other verses from the bundle.
  return {
    record: {
      chapter: record.chapter,
      verse: record.verse,
      language: language as ContentAvailableLocale,
      items: record.items.map((item) => ({
        wordOrder: item.wordOrder,
        sanskritWord: item.sanskritWord,
        ...(item.transliteration
          ? { transliteration: item.transliteration }
          : {}),
        localizedMeaning: item.localizedMeaning,
        ...(item.grammaticalNotes
          ? { grammaticalNotes: item.grammaticalNotes }
          : {}),
        ...(item.contextualNotes
          ? { contextualNotes: item.contextualNotes }
          : {}),
      })),
      sourceReference: record.sourceReference,
      workflowStatus: "draft",
      reviewStatus: "pending",
      isAiAssisted: true,
      status: "provisional",
    },
    source: bundleSource,
  };
}
