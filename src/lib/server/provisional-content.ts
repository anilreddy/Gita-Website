import draftBundle from "../../../data/translations/drafts.bundle.json";
import {
  CONTENT_AVAILABLE_LOCALES,
  type ContentAvailableLocale,
} from "$lib/types/locale";

export interface ProvisionalVerseContent {
  chapter: number;
  verse: number;
  language: ContentAvailableLocale;
  text: string;
  sanskrit: string;
  transliteration: string;
  status: "provisional";
  isAiAssisted: true;
  sourceTitle: string;
  sourceUrl: string;
  sourceLicense: string;
  sourceRightsReviewStatus: string;
}

interface DraftRecord {
  chapter: number;
  verse: number;
  language: string;
  text: string;
  sourceSanskrit: string;
  sourceIast?: string;
  contentOrigin: string;
  workflowStatus: string;
  reviewStatus: string;
  isAiAssisted: boolean;
}

interface DraftBundle {
  source: {
    editionTitle: string;
    sourceUrl: string;
    sourceLicense: string;
    rightsReviewStatus: string;
  };
  records: DraftRecord[];
}

const bundle = draftBundle as DraftBundle;
const supportedDraftLanguages = new Set<string>(CONTENT_AVAILABLE_LOCALES);

export function getProvisionalVerse(
  chapter: number,
  verse: number,
  language: string,
): ProvisionalVerseContent | null {
  if (!supportedDraftLanguages.has(language)) return null;
  const record = bundle.records.find(
    (item) =>
      item.chapter === chapter &&
      item.verse === verse &&
      item.language === language &&
      item.contentOrigin === "original_ai_assisted_draft" &&
      item.workflowStatus === "draft" &&
      item.reviewStatus === "pending" &&
      item.isAiAssisted,
  );
  if (!record) return null;

  return {
    chapter,
    verse,
    language: language as ContentAvailableLocale,
    text: record.text,
    sanskrit: record.sourceSanskrit,
    transliteration: record.sourceIast ?? "",
    status: "provisional",
    isAiAssisted: true,
    sourceTitle: bundle.source.editionTitle,
    sourceUrl: bundle.source.sourceUrl,
    sourceLicense: bundle.source.sourceLicense,
    sourceRightsReviewStatus: bundle.source.rightsReviewStatus,
  };
}

export function getProvisionalChapterVerses(
  chapter: number,
  language: string,
): ProvisionalVerseContent[] {
  if (!supportedDraftLanguages.has(language)) return [];
  return bundle.records
    .filter(
      (item) =>
        item.chapter === chapter &&
        item.language === language &&
        item.contentOrigin === "original_ai_assisted_draft" &&
        item.workflowStatus === "draft" &&
        item.reviewStatus === "pending" &&
        item.isAiAssisted,
    )
    .map((item) => ({
      chapter,
      verse: item.verse,
      language: language as ContentAvailableLocale,
      text: item.text,
      sanskrit: item.sourceSanskrit,
      transliteration: item.sourceIast ?? "",
      status: "provisional" as const,
      isAiAssisted: true as const,
      sourceTitle: bundle.source.editionTitle,
      sourceUrl: bundle.source.sourceUrl,
      sourceLicense: bundle.source.sourceLicense,
      sourceRightsReviewStatus: bundle.source.rightsReviewStatus,
    }));
}
