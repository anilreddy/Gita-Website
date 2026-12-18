import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function mockAssistantAvailable(page: Page, locale: "en" | "te" = "en") {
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
  await page.route(
    `**/api/v1/assistant/suggestions?locale=${locale}`,
    (route) =>
      route.fulfill({
        json: { locale, items: [] },
      }),
  );
}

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

const sanskritCitation = {
  ...citation,
  id: "S2",
  recordId: "approved-sanskrit-2-47",
  kind: "sanskrit",
  title: "Verified Sanskrit verse",
  language: "sa",
  sourceName: "Verified Sanskrit edition",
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
        answer: "ఆమోదిత మూలం ఈ బోధనను వివరిస్తుంది [S1]. [S2]",
        locale: "te",
        aiGenerated: true,
        citations: [citation, sanskritCitation],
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
    page.getByRole("link", { name: "మూల వివరాలను తెరవండి" }).first(),
  ).toHaveAttribute("href", "https://sources.example.org/edition-2");
  await expect(page.getByText("మూల సంస్కృత పాఠం", { exact: true })).toBeVisible();
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
  expect(submitted).toMatchObject({
    locale: "te",
    question,
    history: [],
    reference: { chapter: 2, verse: 47 },
  });
});

test("keeps the newest answer in view when the conversation overflows", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const turns = Array.from({ length: 20 }, (_, index) => ({
      role: index % 2 === 0 ? "user" : "assistant",
      content: "Earlier conversation context. ".repeat(45),
    }));
    sessionStorage.setItem(
      "gita.assistant.conversation.v1.en",
      JSON.stringify(turns),
    );
  });
  await mockAssistantAvailable(page);
  await page.route("**/api/v1/assistant/chat", (route) =>
    route.fulfill({
      json: {
        answer: "The newest answer is visible.",
        locale: "en",
        aiGenerated: true,
        citations: [],
      },
    }),
  );

  await page.goto("/en/assistant");
  const messages = page.locator(".messages");
  await expect
    .poll(() =>
      messages.evaluate(
        (element) => element.scrollHeight > element.clientHeight,
      ),
    )
    .toBe(true);
  await messages.evaluate((element) => {
    element.scrollTop = 0;
  });

  await page
    .getByRole("textbox", { name: "Your question" })
    .fill("What should I study next?");
  await page.getByRole("button", { name: "Ask" }).click();
  await expect(page.getByText("The newest answer is visible.")).toBeVisible();
  await expect
    .poll(() =>
      messages.evaluate(
        (element) =>
          element.scrollTop + element.clientHeight >= element.scrollHeight - 1,
      ),
    )
    .toBe(true);
});

test("clearing a pending response keeps the conversation cleared", async ({
  page,
}) => {
  await mockAssistantAvailable(page);
  let releaseResponse: (() => void) | undefined;
  let notifyRequestStarted: (() => void) | undefined;
  const responseGate = new Promise<void>((resolve) => {
    releaseResponse = resolve;
  });
  const requestStarted = new Promise<void>((resolve) => {
    notifyRequestStarted = resolve;
  });
  await page.route("**/api/v1/assistant/chat", async (route) => {
    notifyRequestStarted?.();
    await responseGate;
    await route.fulfill({
      json: {
        answer: "This late answer should stay cleared.",
        locale: "en",
        aiGenerated: true,
        citations: [],
      },
    });
  });

  await page.goto("/en/assistant");
  await page
    .getByRole("textbox", { name: "Your question" })
    .fill("Please explain this published teaching.");
  const response = page.waitForResponse((item) =>
    item.url().endsWith("/api/v1/assistant/chat"),
  );
  await page.getByRole("button", { name: "Ask" }).click();
  await requestStarted;
  await page.getByRole("button", { name: "Clear conversation" }).click();
  await expect(page.locator(".messages")).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() =>
        sessionStorage.getItem("gita.assistant.conversation.v1.en"),
      ),
    )
    .toBe("[]");

  releaseResponse?.();
  await response;
  await expect(
    page.getByText("This late answer should stay cleared."),
  ).toHaveCount(0);
  await expect(page.locator(".messages")).toHaveCount(0);
  await expect
    .poll(() =>
      page.evaluate(() =>
        sessionStorage.getItem("gita.assistant.conversation.v1.en"),
      ),
    )
    .toBe("[]");
});

test("allows a saved private reflection to be removed from the assistant context", async ({
  page,
}) => {
  await mockAssistantAvailable(page);
  await page.goto("/en/assistant?chapter=2&verse=47");

  const reflection = page.getByRole("textbox", { name: "Private reflection" });
  await reflection.fill("A private thought to revisit.");
  await page
    .getByRole("button", { name: "Save reflection on this device" })
    .click();
  await expect(page.getByText("Reflection saved locally.")).toBeVisible();

  await reflection.fill("");
  const deleteButton = page.getByRole("button", {
    name: "Delete saved reflection",
  });
  await expect(deleteButton).toBeEnabled();
  await deleteButton.click();
  await expect(
    page.getByText("Reflection removed from this device."),
  ).toBeVisible();
  await expect(page.locator(".reflection-card button")).toBeDisabled();
});
