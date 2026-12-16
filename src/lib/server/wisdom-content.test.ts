import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  ApiContentSource,
  ApiWisdomCategory,
  ApiWisdomReference,
  ApiWisdomTopic,
} from "$lib/services/api";
import { fetchWisdomCategory, fetchWisdomTopic } from "./wisdom-content";

const previousApiURL = process.env.API_INTERNAL_URL;

const publishedSource: ApiContentSource = {
  id: 12,
  name: "Editorial source",
  authors: ["Research collective"],
  publisher: "Publisher",
  citation: "Editorial source citation",
  url: "https://example.org/editorial-source",
  license: "CC BY 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  attribution: "Source attribution statement",
};

function verifiedReference(
  overrides: Partial<ApiWisdomReference> = {},
): ApiWisdomReference {
  return {
    chapter: 6,
    verse: 26,
    canonicalRevisionId: 91,
    canonicalContentSha256: "a".repeat(64),
    mappingRationale: "A human-reviewed, explicit relationship.",
    sourceReference: "Edition page 42",
    editionSlug: "verified-edition",
    editionTitle: "Canonical edition",
    editionReference: "Edition reference",
    editionUrl: "https://example.org/edition",
    editionSourceRevision: "sha256:edition-source-revision",
    sourceTitle: "Canonical source",
    sourceCitation: "Canonical source citation",
    sourceUrl: "https://example.org/canonical-source",
    sourcePublisher: "Canonical publisher",
    sourceLicense: "Approved license",
    sourceLicenseUrl: "https://example.org/license",
    sourceAttribution: "Canonical source attribution",
    scriptureVerifiedBy: "Scripture verifier",
    scriptureVerifiedAt: "2026-11-01T09:00:00Z",
    scriptureVerificationMethod: "Independent collation",
    scriptureVerificationEvidence: "Verified against the cited edition.",
    mappingReviewedBy: "Independent mapping reviewer",
    mappingReviewedAt: "2026-11-01T10:00:00Z",
    ...overrides,
  };
}

function publishedTopic(locale: "en" | "te" = "te"): ApiWisdomTopic {
  return {
    slug: "controlling-the-mind",
    categorySlug: "mind-and-attention",
    title: locale === "te" ? "స్థిరమైన మనస్సు" : "Steadying the mind",
    titleLanguage: locale,
    summary: "A reviewed summary.",
    body: "A clearly attributed interpretation.",
    safetyNote: "This is not a substitute for medical care.",
    interpretationType: "practical_interpretation",
    author: "Editorial author",
    attribution: "Editorial attribution statement",
    source: publishedSource,
    language: locale,
    contentPublished: true,
    references: [verifiedReference()],
  };
}

afterEach(() => {
  if (previousApiURL === undefined) delete process.env.API_INTERNAL_URL;
  else process.env.API_INTERNAL_URL = previousApiURL;
  vi.restoreAllMocks();
});

describe("wisdom discovery localization and publication gates", () => {
  it("does not substitute English taxonomy labels into a missing Telugu translation", async () => {
    delete process.env.API_INTERNAL_URL;
    const topic = await fetchWisdomTopic("controlling-the-mind", "te", fetch);
    const category = await fetchWisdomCategory(
      "mind-and-attention",
      "te",
      fetch,
    );
    expect(topic).toMatchObject({
      language: "te",
      contentPublished: false,
      references: [],
    });
    expect(topic?.title).toBeUndefined();
    expect(category).toMatchObject({
      language: "te",
      contentPublished: false,
      topicCount: 3,
    });
    expect(category?.title).toBeUndefined();
    expect(
      category?.topics.every(
        (item) => item.title === undefined && item.contentPublished === false,
      ),
    ).toBe(true);
  });

  it("keeps AI-assisted wisdom drafts out of public fallbacks", async () => {
    delete process.env.API_INTERNAL_URL;
    const topic = await fetchWisdomTopic("controlling-the-mind", "en", fetch);
    expect(topic).toMatchObject({
      slug: "controlling-the-mind",
      contentPublished: false,
      title: "Steadying the mind",
      references: [],
    });
    expect(topic?.summary).toBeUndefined();
    expect(topic?.body).toBeUndefined();
    expect(topic?.reflection).toBeUndefined();
    expect(topic?.isAiAssisted).toBeUndefined();
  });

  it("keeps AI-assisted drafts out of public category fallbacks", async () => {
    delete process.env.API_INTERNAL_URL;
    const category = await fetchWisdomCategory(
      "mind-and-attention",
      "en",
      fetch,
    );
    expect(category?.contentPublished).toBe(false);
    expect(
      category?.topics.every(
        (topic) => topic.body === undefined && topic.summary === undefined,
      ),
    ).toBe(true);
    expect(category?.publishedTopicCount).toBe(0);
  });

  it("strips unpublished AI draft content returned by the backend", async () => {
    process.env.API_INTERNAL_URL = "http://127.0.0.1:8080";
    const response = {
      ...publishedTopic("en"),
      title: "Unpublished AI title",
      summary: "Private AI draft summary",
      body: "PRIVATE_AI_DRAFT_BODY",
      reflection: "Private AI draft reflection",
      contentPublished: false,
      contentStatus: "provisional" as const,
      isAiAssisted: true,
    };
    const fetcher = vi.fn(async () =>
      Response.json(response),
    ) as unknown as typeof fetch;
    const topic = await fetchWisdomTopic("controlling-the-mind", "en", fetcher);
    expect(topic).toMatchObject({
      slug: "controlling-the-mind",
      contentPublished: false,
      title: "Steadying the mind",
      references: [],
    });
    expect(JSON.stringify(topic)).not.toContain("PRIVATE_AI_DRAFT");
    expect(topic?.summary).toBeUndefined();
    expect(topic?.body).toBeUndefined();
    expect(topic?.reflection).toBeUndefined();
    expect(topic?.isAiAssisted).toBeUndefined();
  });

  it("accepts only exact-locale published content with complete scripture traceability", async () => {
    process.env.API_INTERNAL_URL = "http://127.0.0.1:8080";
    const response = publishedTopic();
    const fetcher = vi.fn(async () =>
      Response.json(response),
    ) as unknown as typeof fetch;
    const topic = await fetchWisdomTopic("controlling-the-mind", "te", fetcher);
    expect(topic?.contentPublished).toBe(true);
    expect(topic?.title).toBe("స్థిరమైన మనస్సు");
    expect(topic?.attribution).toBe("Editorial attribution statement");
    expect(topic?.source?.attribution).toBe("Source attribution statement");
    expect(topic?.references).toHaveLength(1);
    expect(topic?.references[0].canonicalRevisionId).toBe(91);
    expect(topic?.references[0].scriptureVerifiedBy).toBe("Scripture verifier");
  });

  it("keeps category publication and source attribution attached to the requested locale", async () => {
    process.env.API_INTERNAL_URL = "http://127.0.0.1:8080";
    const response: ApiWisdomCategory = {
      slug: "mind-and-attention",
      title: "మనస్సు మరియు ఏకాగ్రత",
      titleLanguage: "te",
      description: "Reviewed localized category description.",
      author: "Category author",
      attribution: "Category attribution statement",
      source: publishedSource,
      language: "te",
      topicCount: 3,
      publishedTopicCount: 0,
      contentPublished: true,
      topics: [],
    };
    const fetcher = vi.fn(async () =>
      Response.json(response),
    ) as unknown as typeof fetch;
    const category = await fetchWisdomCategory(
      "mind-and-attention",
      "te",
      fetcher,
    );
    expect(category?.contentPublished).toBe(true);
    expect(category?.titleLanguage).toBe("te");
    expect(category?.attribution).toBe("Category attribution statement");
    expect(category?.source?.attribution).toBe("Source attribution statement");
  });

  it("drops a published response with incomplete provenance instead of presenting it as scripture-linked", async () => {
    process.env.API_INTERNAL_URL = "http://127.0.0.1:8080";
    const response = {
      ...publishedTopic("en"),
      references: [
        verifiedReference({ sourceUrl: "http://not-https.example/source" }),
      ],
    };
    const fetcher = vi.fn(async () =>
      Response.json(response),
    ) as unknown as typeof fetch;
    const topic = await fetchWisdomTopic("controlling-the-mind", "en", fetcher);
    expect(topic?.contentPublished).toBe(false);
    expect(topic?.references).toEqual([]);
    expect(topic?.title).toBe("Steadying the mind");
  });

  it("does not display content published in another language as a Telugu translation", async () => {
    process.env.API_INTERNAL_URL = "http://127.0.0.1:8080";
    const response = publishedTopic("en");
    const fetcher = vi.fn(async () =>
      Response.json(response),
    ) as unknown as typeof fetch;
    const topic = await fetchWisdomTopic("controlling-the-mind", "te", fetcher);
    expect(topic?.contentPublished).toBe(false);
    expect(topic?.title).toBeUndefined();
    expect(topic?.references).toEqual([]);
  });
});
