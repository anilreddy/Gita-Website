import draftBundle from "../../../data/explanations/drafts.bundle.json";
import {
  CONTENT_AVAILABLE_LOCALES,
  type ContentAvailableLocale,
} from "$lib/types/locale";
export interface DraftSimpleExplanation {
  chapter: number;
  verse: number;
  language: ContentAvailableLocale;
  simpleExplanation: string;
  keyTeaching: string;
  practicalApplication: string;
  context: string;
  workflowStatus: "draft";
  reviewStatus: "pending";
  isAiAssisted: true;
  sourceReference: string;
}

interface DraftExplanationRecord {
  chapter: number;
  verse: number;
  language: string;
  simpleExplanation: string;
  keyTeaching: string;
  practicalApplication: string;
  context: string;
  workflowStatus: string;
  reviewStatus: string;
  isAiAssisted: boolean;
  sourceReference: string;
  contentOrigin: string;
}

interface DraftExplanationBundle {
  source: {
    editionTitle: string;
    sourceUrl: string;
    sourceLicense: string;
    sourceAttribution: string;
    rightsReviewStatus: string;
  };
  records: DraftExplanationRecord[];
}

export interface DraftExplanationSource {
  editionTitle: string;
  sourceUrl: string;
  sourceLicense: string;
  sourceAttribution: string;
  rightsReviewStatus: string;
}

const bundle = draftBundle as DraftExplanationBundle;
const supportedLanguages = new Set<string>(CONTENT_AVAILABLE_LOCALES);

export function getDraftSimpleExplanation(
  chapter: number,
  verse: number,
  language: string,
): { record: DraftSimpleExplanation; source: DraftExplanationSource } | null {
  if (!supportedLanguages.has(language)) return null;

  const record = bundle.records.find(
    (item) =>
      item.chapter === chapter &&
      item.verse === verse &&
      item.language === language &&
      item.contentOrigin === "original_ai_assisted_simple_explanation" &&
      item.workflowStatus === "draft" &&
      item.reviewStatus === "pending" &&
      item.isAiAssisted === true,
  );

  if (!record) return null;

  return {
    record: {
      chapter: record.chapter,
      verse: record.verse,
      language: language as ContentAvailableLocale,
      simpleExplanation: record.simpleExplanation,
      keyTeaching: record.keyTeaching,
      practicalApplication: record.practicalApplication,
      context: record.context,
      workflowStatus: "draft",
      reviewStatus: "pending",
      isAiAssisted: true,
      sourceReference: record.sourceReference,
    },
    source: bundle.source,
  };
}
