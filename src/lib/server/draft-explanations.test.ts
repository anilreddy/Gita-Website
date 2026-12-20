import { describe, expect, it } from "vitest";
import { getDraftSimpleExplanation } from "./draft-explanations";

describe("simple explanation drafts", () => {
  it.each(["en", "hi", "te"])("loads the first verse draft in %s", (language) => {
    const result = getDraftSimpleExplanation(1, 1, language);

    expect(result).not.toBeNull();
    expect(result?.record).toMatchObject({
      chapter: 1,
      verse: 1,
      language,
      workflowStatus: "draft",
      reviewStatus: "pending",
      isAiAssisted: true,
    });
    expect(result?.record.simpleExplanation.trim().length).toBeGreaterThan(0);
    expect(result?.record.keyTeaching.trim().length).toBeGreaterThan(0);
    expect(result?.record.practicalApplication.trim().length).toBeGreaterThan(0);
    expect(result?.record.context.trim().length).toBeGreaterThan(0);
    expect(result?.source.rightsReviewStatus).toBe("pending");
  });

  it("does not expose draft explanations for unsupported locales", () => {
    expect(getDraftSimpleExplanation(1, 1, "kn")).toBeNull();
    expect(getDraftSimpleExplanation(1, 1, "ta")).toBeNull();
    expect(getDraftSimpleExplanation(1, 1, "ml")).toBeNull();
  });

  it("returns null for a verse that does not exist", () => {
    expect(getDraftSimpleExplanation(99, 99, "en")).toBeNull();
  });
});
