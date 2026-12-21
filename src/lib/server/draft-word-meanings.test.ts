import { describe, expect, it } from "vitest";
import {
  countDraftWordMeaningRecords,
  getDraftWordMeanings,
  isDraftWordMeaningBundleComplete,
  isProvisionalDraftWordMeaningRecord,
} from "./draft-word-meanings";

const draftRecord = {
  contentOrigin: "original_ai_assisted_sanskrit_gloss",
  workflowStatus: "draft",
  reviewStatus: "pending",
  isAiAssisted: true,
} as const;

describe("draft word meanings (server-side provisional gate)", () => {
  it("reports the checked-in records and validates completeness", () => {
    const counts = countDraftWordMeaningRecords();
    expect(counts.total).toBeGreaterThan(0);
    expect(counts.total).toBeLessThanOrEqual(2099);
    expect(Object.values(counts.byLanguage).reduce((sum, count) => sum + count, 0)).toBe(
      counts.total,
    );
    expect(isDraftWordMeaningBundleComplete()).toBe(
      counts.total === 2100 &&
        counts.byLanguage.en === 700 &&
        counts.byLanguage.hi === 700 &&
        counts.byLanguage.te === 700,
    );
  });

  it.each([
    ["en", 3],
    ["hi", 3],
    ["te", 1],
  ] as const)(
    "serves a labelled provisional draft in %s only when the full bundle exists",
    (language, verse) => {
      const result = getDraftWordMeanings(1, verse, language);

      if (!isDraftWordMeaningBundleComplete()) {
        expect(result).toBeNull();
        return;
      }

      expect(result).not.toBeNull();
      expect(result?.record).toMatchObject({
        chapter: 1,
        verse,
        language,
        workflowStatus: "draft",
        reviewStatus: "pending",
        isAiAssisted: true,
        status: "provisional",
      });
      expect(result?.record.items.length).toBeGreaterThan(0);
      for (const item of result?.record.items ?? []) {
        expect(item.sanskritWord.trim().length).toBeGreaterThan(0);
        expect(item.localizedMeaning.trim().length).toBeGreaterThan(0);
        expect(Object.keys(item)).toEqual(
          expect.arrayContaining(["localizedMeaning", "sanskritWord", "wordOrder"]),
        );
        expect(item).not.toHaveProperty("generationModel");
        expect(item).not.toHaveProperty("promptVersion");
      }
      expect(result?.record).not.toHaveProperty("generationModel");
      expect(result?.record).not.toHaveProperty("sourceSanskrit");
      expect(result?.source.rightsReviewStatus).toBe("pending");
    },
  );

  it("does not expose draft word meanings for unsupported locales", () => {
    expect(getDraftWordMeanings(1, 1, "kn")).toBeNull();
    expect(getDraftWordMeanings(1, 1, "ta")).toBeNull();
    expect(getDraftWordMeanings(1, 1, "ml")).toBeNull();
  });

  it("returns null for a verse that does not exist", () => {
    expect(getDraftWordMeanings(99, 99, "en")).toBeNull();
  });

  it("serves the restored Telugu word meaning for 15.13", () => {
    const result = getDraftWordMeanings(15, 13, "te");
    expect(result).not.toBeNull();
    expect(result?.record.items).toContainEqual(
      expect.objectContaining({
        sanskritWord: "भूत्वा",
        transliteration: "bhūtvā",
        localizedMeaning: "అయి; రూపంలో ఉండి",
      }),
    );
  });t { describe, expect, it } from "vitest";
import {
  countDraftWordMeaningRecords,
  getDraftWordMeanings,
  isDraftWordMeaningBundleComplete,
  isProvisionalDraftWordMeaningRecord,
} from "./draft-word-meanings";

const draftRecord = {
  contentOrigin: "original_ai_assisted_sanskrit_gloss",
  workflowStatus: "draft",
  reviewStatus: "pending",
  isAiAssisted: true,
} as const;

describe("draft word meanings (server-side provisional gate)", () => {
  it("reports the checked-in records and validates completeness", () => {
    const counts = countDraftWordMeaningRecords();
    expect(counts.total).toBeGreaterThan(0);
    expect(counts.total).toBeLessThanOrEqual(2099);
    expect(Object.values(counts.byLanguage).reduce((sum, count) => sum + count, 0)).toBe(
      counts.total,
    );
    expect(isDraftWordMeaningBundleComplete()).toBe(
      counts.total === 2100 &&
        counts.byLanguage.en === 700 &&
        counts.byLanguage.hi === 700 &&
        counts.byLanguage.te === 700,
    );
  });

  it.each([
    ["en", 3],
    ["hi", 3],
    ["te", 1],
  ] as const)(
    "serves a labelled provisional draft in %s only when the full bundle exists",
    (language, verse) => {
      const result = getDraftWordMeanings(1, verse, language);

      if (!isDraftWordMeaningBundleComplete()) {
        expect(result).toBeNull();
        return;
      }

      expect(result).not.toBeNull();
      expect(result?.record).toMatchObject({
        chapter: 1,
        verse,
        language,
        workflowStatus: "draft",
        reviewStatus: "pending",
        isAiAssisted: true,
        status: "provisional",
      });
      expect(result?.record.items.length).toBeGreaterThan(0);
      for (const item of result?.record.items ?? []) {
        expect(item.sanskritWord.trim().length).toBeGreaterThan(0);
        expect(item.localizedMeaning.trim().length).toBeGreaterThan(0);
        expect(Object.keys(item)).toEqual(
          expect.arrayContaining(["localizedMeaning", "sanskritWord", "wordOrder"]),
        );
        expect(item).not.toHaveProperty("generationModel");
        expect(item).not.toHaveProperty("promptVersion");
      }
      expect(result?.record).not.toHaveProperty("generationModel");
      expect(result?.record).not.toHaveProperty("sourceSanskrit");
      expect(result?.source.rightsReviewStatus).toBe("pending");
    },
  );

  it("does not expose draft word meanings for unsupported locales", () => {
    expect(getDraftWordMeanings(1, 1, "kn")).toBeNull();
    expect(getDraftWordMeanings(1, 1, "ta")).toBeNull();
    expect(getDraftWordMeanings(1, 1, "ml")).toBeNull();
  });

  it("returns null for a verse that does not exist", () => {
    expect(getDraftWordMeanings(99, 99, "en")).toBeNull();
  });

  it("returns null for te 15.13, which is intentionally absent from the snapshot", () => {
    expect(getDraftWordMeanings(15, 13, "te")).toBeNull();
    if (isDraftWordMeaningBundleComplete()) {
      expect(getDraftWordMeanings(15, 13, "en")).not.toBeNull();
    }
  });

  it("never serves a non-draft / verified-looking record as provisional", () => {
    expect(isProvisionalDraftWordMeaningRecord(draftRecord)).toBe(true);
    expect(
      isProvisionalDraftWordMeaningRecord({
        ...draftRecord,
        workflowStatus: "published",
      }),
    ).toBe(false);
    expect(
      isProvisionalDraftWordMeaningRecord({
        ...draftRecord,
        workflowStatus: "reviewed",
      }),
    ).toBe(false);
    expect(
      isProvisionalDraftWordMeaningRecord({
        ...draftRecord,
        reviewStatus: "approved",
      }),
    ).toBe(false);
    expect(
      isProvisionalDraftWordMeaningRecord({
        ...draftRecord,
        reviewStatus: "verified",
      }),
    ).toBe(false);
    expect(
      isProvisionalDraftWordMeaningRecord({
        ...draftRecord,
        isAiAssisted: false,
      }),
    ).toBe(false);
    expect(
      isProvisionalDraftWordMeaningRecord({
        ...draftRecord,
        contentOrigin: "human_translation",
      }),
    ).toBe(false);
    expect(
      isProvisionalDraftWordMeaningRecord({
        ...draftRecord,
        contentOrigin: "published_gloss",
      }),
    ).toBe(false);
  });
});
