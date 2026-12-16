import { expect, test } from "@playwright/test";

const citation = {
  id: "S1",
  recordId: "approved-translation-2-47",
  kind: "translation",
  title: "Reviewed Telugu translation",
  language: "te",
  reference: "2:47",
  href: "/te/gita/chapter-2/verse-47",
  sourceName: "Approved public edition",
  sourceCitation: "Reviewed source citation, edition 2",
  sourceUrl: "https://sources.example.org/edition-2",
  publisher: "GITA Editorial Review",
  authors: ["Language review team"],
  license: "CC BY 4.0",
  licenseUrl: "https://creativecommons.org/licenses/by/4.0/",
  attribution: "Attribution required by source terms.",
  isAiAssisted: false,
  published: true,
  verified: true,
  rightsCleared: true,
};

test("localized assistant answers from cited sources and keeps verse context", async ({
  page,
}) => {
  await page.route("**/api/v1/assistant/status", (route) =>
    route.fulfill({
      json: {
        enabled: true,
        supportedLocales: ["en", "te", "hi", "kn", "ta", "ml"],
        requiresApprovedSources: true,
        conversationStoredOnServer: false,
      },
    }),
  );
  await page.route("**/api/v1/assistant/suggestions?locale=te", (route) =>
    route.fulfill({
      json: {
        locale: "te",
        items: [
          { id: "verse-context", text: "ప్రచురిత మూలాల ఆధారంగా శ్లోకాన్ని వివరించండి." },
        ],
      },
    }),
  );

  let submitted: unknown;
  await page.route("**/api/v1/assistant/chat", async (route) => {
    submitted = route.request().postDataJSON();
    await route.fulfill({
      json: {
        answer: "ఆమోదిత మూలం ఈ బోధనను వివరిస్తుంది [S1].",
        locale: "te",
        aiGenerated: true,
        citations: [citation],
      },
    });
  });

  await page.goto("/te/assistant?chapter=2&verse=47");
  await expect(
    page.getByRole("heading", { level: 1, name: "GITA అభ్యాస సహాయకుడు" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "2:47" })).toBeVisible();
  await expect(page.getByText(/కాన్ఫిగర్ చేసిన AI ప్రొవైడర్/)).toBeVisible();

  const question = "ప్రచురిత అనువాదంలో ఈ బోధన ఏమి చెబుతుంది?";
  await page.getByRole("textbox", { name: "మీ ప్రశ్న" }).fill(question);
  await page.getByRole("button", { name: "అడగండి" }).click();

  await expect(page.getByText("ఆమోదిత మూలం ఈ బోధనను వివరిస్తుంది")).toBeVisible();
  const inlineCitation = page.getByRole("link", { name: "[S1]" });
  await expect(inlineCitation).toHaveAttribute(
    "href",
    "/te/gita/chapter-2/verse-47",
  );
  await expect(
    page.getByRole("link", { name: "మూల వివరాలను తెరవండి" }),
  ).toHaveAttribute("href", "https://sources.example.org/edition-2");
  expect(submitted).toMatchObject({
    locale: "te",
    question,
    history: [],
    reference: { chapter: 2, verse: 47 },
  });
});
