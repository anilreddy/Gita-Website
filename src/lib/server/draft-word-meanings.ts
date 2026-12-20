import draftBundle from "../../../data/word-meanings/drafts.bundle.json";
import {
  CONTENT_AVAILABLE_LOCALES,
  type ContentAvailableLocale,
} from "$lib/types/locale";

/**
 * Server-side provisional gate for word-by-word meanings.
 *
 * Mirrors src/lib/server/provisional-content.ts and
 * src/lib/server/draft-explanations.ts: the bundle lives under data/ (never
 * under static/), so the browser can never fetch the whole 700-verse file.
 * Only the single matching verse is returned, and only when the record is
 * an AI-assisted draft still pending review. Anything else — a reviewed,
 * published, or otherwise verified-looking record, a wrong content origin,
 * or an unsupported locale — returns null and is never served as
 * provisional content.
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

interface DraftWordMeaningBundle {
  source: {
    editionTitle: string;
    sourceUrl: string;
    sourceLicense: string;
    sourceAttribution: string;
    rightsReviewStatus: string;
  };
  records: DraftWordMeaningRecord[];
}

const bundle = draftBundle as DraftWordMeaningBundle;
const supportedLanguages = new Set<string>(CONTENT_AVAILABLE_LOCALES);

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
  if (!supportedLanguages.has(language)) return null;

  const record = bundle.records.find(
    (item) =>
      item.chapter === chapter &&
      item.verse === verse &&
      item.language === language &&
      isProvisionalDraftWordMeaningRecord(item),
  );

  if (!record) return null;

  // Return a whitelisted per-verse slice only: no generation metadata
  // (generationModel, promptVersion, generatedAt, reviewer, reviewedAt),
  // no source Sanskrit/IAST (the verse itself carries those), and no other
  // verses from the bundle.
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
    source: bundle.source,
  };
}
