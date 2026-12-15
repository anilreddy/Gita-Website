import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const targetWidths = [320, 360, 390, 430, 768, 1024, 1280, 1440];

test('homepage renders the cinematic GITA experience and all 18 chapter markers', async ({
  page,
}) => {
  await page.goto('/en');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Discover the wisdom',
  );
  await expect(
    page.getByRole('link', { name: 'Explore the Bhagavad Gita' }).first(),
  ).toBeVisible();
  await expect(page.locator('.hero-art')).toHaveAttribute(
    'alt',
    /Krishna guiding Arjuna/,
  );
  await expect(page.locator('.chapter-progression a')).toHaveCount(18);
  await expect(
    page.getByText('Publication note:', { exact: false }),
  ).toBeVisible();
});

test.describe('ambient music player', () => {
  test.use({ serviceWorkers: 'block' });

  test('announces audio failures and reloads the source when retrying', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const testWindow = window as unknown as Window & {
        __ambientMusicTest: { playCalls: number; loadCalls: number };
      };
      testWindow.__ambientMusicTest = { playCalls: 0, loadCalls: 0 };

      HTMLMediaElement.prototype.play = function () {
        testWindow.__ambientMusicTest.playCalls += 1;
        return Promise.reject(new Error('simulated playback failure'));
      };
      HTMLMediaElement.prototype.load = function () {
        testWindow.__ambientMusicTest.loadCalls += 1;
      };
    });

    await page.goto('/en');
    const playButton = page.getByRole('button', { name: /Play divine flute/ });
    await playButton.click();

    const errorMessage = page
      .getByRole('status')
      .filter({ hasText: 'Music could not be loaded.' });
    await expect(errorMessage).toContainText('Please try again.');
    await expect(
      page.getByRole('link', { name: 'Flute: Bansuri.arvind · CC BY-SA 3.0' }),
    ).toBeVisible();

    await playButton.click();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (
              window as unknown as Window & {
                __ambientMusicTest: { playCalls: number; loadCalls: number };
              }
            ).__ambientMusicTest,
        ),
      )
      .toEqual({ playCalls: 2, loadCalls: 2 });
    await expect(errorMessage).toContainText('Please try again.');
  });
});

test('language switching retains the chapter and verse reference without an English fallback', async ({
  page,
}) => {
  await page.goto('/en/gita/chapter-2/verse-47');
  await expect(page.locator('html')).toHaveAttribute('data-theme', /^(light|dark)$/);
  await page.getByRole('combobox', { name: 'Language' }).selectOption('te');
  await expect(page).toHaveURL(/\/te\/gita\/chapter-2\/verse-47$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'te');
  await expect(
    page.getByText(
      'Provisional community draft · AI-assisted · not independently verified. Corrections are welcome and will be reviewed before publication.',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(page.locator('.translation[lang="te"]')).toBeVisible();
  await expect(
    page.getByText(
      'This reference is valid, but its text and translation are not yet reviewed for publication.',
    ),
  ).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('2');
});

test('community comparison is discoverable and localized without exposing unpublished content', async ({
  page,
}) => {
  const response = await page.goto('/te/community');
  expect(response?.headers()['referrer-policy']).toBe(
    'strict-origin-when-cross-origin',
  );
  const verificationResponse = await page.request.get('/te/community/verify');
  expect(verificationResponse.headers()['referrer-policy']).toBe('no-referrer');
  await expect(page.locator('html')).toHaveAttribute('lang', 'te');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'అనువాదాలను పోల్చండి',
  );
  await expect(page.getByText('శ్లోకాన్ని పోల్చండి', { exact: true })).toBeVisible();
  await expect(
    page.getByText(/ప్రచురిత పోలికల్లో హక్కులు పరిశీలించిన సంచికలే ఉంటాయి/),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'సముదాయం', exact: true }).first(),
  ).toHaveAttribute('href', '/te/community');
  await expect(
    page.getByText(/తాత్కాలిక AI ముసాయిదాలను వేరుగా గుర్తిస్తాం/),
  ).toBeVisible();
});

test('community page sections align on desktop and remain usable on mobile', async ({
  page,
}) => {
  const readLayout = () =>
    page.evaluate(() => {
      const rect = (selector: string) => {
        const element = document.querySelector(selector);
        if (!element) throw new Error(`Missing layout element: ${selector}`);
        const { left, right, top, bottom, width } =
          element.getBoundingClientRect();
        return { left, right, top, bottom, width };
      };

      return {
        viewportWidth: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        content: rect('.community-content'),
        notice: rect('.notice-bar'),
        compare: rect('.compare-panel'),
        contribution: rect('.contribution-grid'),
        account: rect('.account-panel'),
        suggestions: rect('.suggestions-panel'),
        form: rect('.reference-form'),
        chapterInput: rect('.reference-form label:nth-child(1) input'),
        verseInput: rect('.reference-form label:nth-child(2) input'),
        compareButton: rect('.reference-form .button'),
        ambientMusic: rect('.ambient-music'),
      };
    });
  const overlaps = (
    first: { left: number; right: number; top: number; bottom: number },
    second: { left: number; right: number; top: number; bottom: number },
  ) =>
    first.left < second.right &&
    first.right > second.left &&
    first.top < second.bottom &&
    first.bottom > second.top;

  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/en/community');
  const desktop = await readLayout();
  expect(desktop.scrollWidth).toBe(desktop.viewportWidth);
  for (const section of [
    desktop.notice,
    desktop.compare,
    desktop.contribution,
  ]) {
    expect(Math.abs(section.left - desktop.content.left)).toBeLessThanOrEqual(
      1,
    );
    expect(Math.abs(section.right - desktop.content.right)).toBeLessThanOrEqual(
      1,
    );
  }
  expect(
    Math.abs(desktop.account.top - desktop.suggestions.top),
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(desktop.account.bottom - desktop.suggestions.bottom),
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(desktop.account.width - desktop.suggestions.width),
  ).toBeLessThanOrEqual(1);
  expect(desktop.suggestions.left).toBeGreaterThan(desktop.account.right);
  expect(overlaps(desktop.ambientMusic, desktop.content)).toBe(false);

  await page.setViewportSize({ width: 390, height: 844 });
  const mobile = await readLayout();
  expect(mobile.scrollWidth).toBe(mobile.viewportWidth);
  for (const section of [mobile.notice, mobile.compare, mobile.contribution]) {
    expect(Math.abs(section.left - mobile.content.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(section.right - mobile.content.right)).toBeLessThanOrEqual(
      1,
    );
  }
  expect(
    Math.abs(mobile.account.left - mobile.suggestions.left),
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(mobile.account.width - mobile.suggestions.width),
  ).toBeLessThanOrEqual(1);
  expect(mobile.suggestions.top).toBeGreaterThan(mobile.account.bottom);
  expect(
    Math.abs(mobile.chapterInput.top - mobile.verseInput.top),
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(mobile.compareButton.left - mobile.form.left),
  ).toBeLessThanOrEqual(1);
  expect(
    Math.abs(mobile.compareButton.right - mobile.form.right),
  ).toBeLessThanOrEqual(1);
  expect(mobile.compareButton.top).toBeGreaterThan(mobile.chapterInput.bottom);
  expect(overlaps(mobile.ambientMusic, mobile.content)).toBe(false);
});

test('provisional verse corrections open the localized community contribution flow', async ({ page }) => {
  await page.goto('/te/gita/chapter-2/verse-47');
  const correctionLink = page.getByRole('link', { name: 'సవరణను సూచించండి' });
  await expect(correctionLink).toHaveAttribute(
    'href',
    '/te/community?chapter=2&verse=47',
  );
  await correctionLink.click();
  await expect(page).toHaveURL(/\/te\/community\?chapter=2&verse=47$/);
  await expect(page.locator('.provisional-target')).toBeVisible();
  await expect(page.locator('.provisional-target')).toContainText('తాత్కాలిక ముసాయిదా');
  await expect(
    page.getByRole('button', { name: 'సహకరించడానికి సైన్ ఇన్ చేయండి' }),
  ).toBeVisible();
});

test('chapter exploration and localized navigation work', async ({ page }) => {
  await page.goto('/te/gita');
  await expect(
    page.getByRole('heading', { name: 'ప్రచురితమైన అనువాదాల ప్రగతి' }),
  ).toBeVisible();
  await expect(page.getByRole('status')).toContainText(
    'భాషల వారీ పూర్తి స్థితి ప్రస్తుతం అందుబాటులో లేదు.',
  );
  await expect(page.locator('.chapter-card')).toHaveCount(18);
  await page.locator('.chapter-card').nth(1).click();
  await expect(page).toHaveURL(/\/te\/gita\/chapter-2$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveAttribute(
    'lang',
    'sa',
  );
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'साङ्ख्ययोग',
  );
  await expect(page.locator('.verse-card--compact')).toHaveCount(72);
});

test('reference search handles valid and empty queries', async ({ page, browser }) => {
  await page.goto('/en/search');
  const heroInner = await page.locator('.search-hero .page-hero__inner').boundingBox();
  const searchForm = await page.locator('.search-hero .search-form').boundingBox();
  const resultsSection = await page.locator('.search-results-section').boundingBox();
  expect(heroInner?.x).toBeLessThan(100);
  expect(searchForm?.width).toBeGreaterThan(600);
  expect(resultsSection?.x).toBeLessThan(100);

  const mobileContext = await browser.newContext({
    serviceWorkers: 'block',
    viewport: { width: 320, height: 844 },
  });
  try {
    const mobilePage = await mobileContext.newPage();
    await mobilePage.goto('/en/search', { waitUntil: 'domcontentloaded' });
    const mobileForm = await mobilePage.locator('.search-hero .search-form').boundingBox();
    expect(mobileForm).not.toBeNull();
    expect(mobileForm!.x + mobileForm!.width).toBeLessThanOrEqual(320);
  } finally {
    await mobileContext.close();
  }

  const search = page.getByRole('searchbox', {
    name: 'Search a reference, chapter, or topic',
  });
  await search.fill('2:47');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/en\/search\?q=2%3A47/);
  await expect(
    page.getByRole('link', { name: /Verse reference 2:47/ }),
  ).toHaveAttribute('href', '/en/gita/chapter-2/verse-47');
  await page.goto('/en/search?q=not-a-real-topic');
  await expect(page.getByRole('status')).toContainText('No matches found');
});

test('anonymous bookmarks persist after refresh', async ({ page }) => {
  await page.goto('/en/gita/chapter-2/verse-47');
  const save = page.getByRole('button', { name: 'Save verse' });
  await save.click();
  await expect(
    page.getByRole('button', { name: 'Remove saved verse' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(
    page.getByRole('button', { name: 'Remove saved verse' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/en/bookmarks');
  await expect(
    page.locator('a[href="/en/gita/chapter-2/verse-47"]'),
  ).toBeVisible();
});

test('mobile navigation is operable by touch and Escape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/en');
  const menuButton = page.getByRole('button', { name: 'Open navigation menu' });
  await menuButton.click();
  await expect(page.locator('#mobile-navigation')).toBeVisible();
  const closeButton = page.getByRole('button', { name: 'Close' });
  await expect(closeButton).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('#mobile-navigation')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page
    .locator('#mobile-navigation')
    .getByRole('link', { name: 'The Gita', exact: true })
    .click();
  await expect(page).toHaveURL(/\/en\/gita$/);
  await page.getByRole('button', { name: 'Open navigation menu' }).click();
  await page
    .locator('#mobile-navigation')
    .getByRole('combobox', { name: 'Language' })
    .selectOption('te');
  await expect(page).toHaveURL(/\/te\/gita$/);
  await expect(page.locator('#mobile-navigation')).toHaveCount(0);
});

test('no horizontal overflow at target browser widths across key routes', async ({
  browser,
}) => {
  const routes = [
    '/en',
    '/te/gita',
    '/en/community',
    '/hi/gita/chapter-2/verse-47',
  ];
  for (const width of targetWidths) {
    const context = await browser.newContext({
      serviceWorkers: 'block',
      viewport: { width, height: 900 },
    });
    try {
      const page = await context.newPage();
      for (const route of routes) {
        await page.goto(route, { waitUntil: 'domcontentloaded' });
        await page.locator('main').waitFor({ state: 'visible' });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth,
        );
        expect(overflow, `${route} overflows at ${width}px`).toBe(false);
      }
    } finally {
      await context.close();
    }
  }
});

test('dark mode darkens page surfaces and selected theme controls', async ({
  page,
}) => {
  await page.goto('/en/settings');
  const darkChoice = page
    .locator('.theme-options label')
    .filter({ has: page.locator('input[name="theme"][value="dark"]') });
  await darkChoice.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(darkChoice).toHaveClass(/chosen/);

  const settingsBackground = await page
    .locator('main.page-surface')
    .evaluate((element) => getComputedStyle(element).backgroundColor);
  const selectedBackground = await darkChoice.evaluate(
    (element) => getComputedStyle(element).backgroundColor,
  );
  expect(settingsBackground).toBe('rgb(17, 26, 39)');
  expect(selectedBackground).toBe('rgb(48, 59, 74)');

  await page.goto('/en');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const homepageSections = await page.evaluate(() => ({
    chapters: getComputedStyle(document.querySelector('.chapters-section')!)
      .backgroundColor,
    journey: getComputedStyle(document.querySelector('.journey-section')!)
      .backgroundColor,
  }));
  expect(homepageSections.chapters).toBe('rgb(24, 35, 51)');
  expect(homepageSections.journey).toBe('rgb(27, 40, 56)');
});

test('reduced-motion preference removes non-essential hero animation', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/en');
  const animation = await page
    .locator('.hero-copy')
    .evaluate((element) => getComputedStyle(element).animationName);
  expect(animation).toBe('none');
});

test('offline navigation reuses a visited page and the application shell', async ({
  page,
  context,
}) => {
  await page.goto('/en');
  await page.evaluate(async () => {
    if ('serviceWorker' in navigator) await navigator.serviceWorker.ready;
  });
  // Reload once under service-worker control so the page cache receives the response.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Discover the wisdom',
  );
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Discover the wisdom',
  );
  await context.setOffline(false);
});

test('homepage passes axe WCAG 2.2 AA automated checks', async ({ page }) => {
  await page.goto('/en');
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    results.violations,
    JSON.stringify(results.violations, null, 2),
  ).toEqual([]);
});
