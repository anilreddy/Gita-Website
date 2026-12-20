import { describe, expect, it } from "vitest";
import {
  countDraftWordMeaningRecords,
  getDraftWordMeanings,
  isProvisionalDraftWordMeaningRecord,
} from "./draft-word-meanings";

const draftRecord = {
  contentOrigin: "original_ai_assisted_sanskrit_gloss",
  workflowStatus: "draft",
  reviewStatus: "pending",
  isAiAssisted: true,
} as const;

describe("draft word meanings (server-side provisional gate)", () => {
  it("loads every record from the split bundle: 2,099, en 700 / hi 700 / te 699", () => {
    expect(countDraftWordMeaningRecords()).toEqual({
      total: 2099,
      byLanguage: { en: 700, hi: 700, te: 699 },
    });
  });

  it.each(["en", "hi", "te"])(
    "serves only the matching verse as a labelled provisional draft in %s",
    (language) => {
      const result = getDraftWordMeanings(1, 1, language);

      expect(result).not.toBeNull();
      expect(result?.record).toMatchObject({
        chapter: 1,
        verse: 1,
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
        // The served slice is whitelisted: no generation/provenance metadata.
        expect(Object.keys(item).sort()).toEqual(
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
    // The other locales do carry it, so the gate is per-verse, not per-chapter.
    expect(getDraftWordMeanings(15, 13, "en")).not.toBeNull();
  });

  it("never serves a non-draft / verified-looking record as provisional", () => {
    expect(isProvisionalDraftWordMeaningRecord(draftRecord)).toBe(true);
    // Published / reviewed / approved-looking records must not pass the gate.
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
    // A human-authored or differently-sourced record is not a draft gloss.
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
