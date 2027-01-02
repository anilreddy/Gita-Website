import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const targetWidths = [320, 360, 375, 390, 430, 768, 1024, 1280, 1440];
const localizedAlignmentWidths = [320, 390, 768, 1440];
const localizedLocales = ['en', 'te', 'hi', 'kn', 'ta', 'ml'];
const communityResponsiveWidths = [
  320, 390, 480, 481, 560, 561, 680, 768, 850, 851, 1024, 1150, 1280, 1440,
];
const localizedLayoutRoutes = [
  { path: '/wisdom', top: '.page-hero__inner', content: '.category-list' },
  { path: '/gita', top: '.page-hero__inner', content: '.explorer-content' },
  { path: '/learn', top: '.page-hero__inner', content: '.learning-layout' },
  { path: '/bookmarks', top: '.page-hero__inner', content: '.bookmarks-content' },
  { path: '/my-gita', top: '.page-hero__inner', content: '.journey-layout' },
  { path: '/search', top: '.page-hero__inner', content: '.search-results-section' },
  {
    path: '/wisdom/category/emotions-and-resilience',
    top: '.page-hero__inner',
    content: '.wisdom-detail-content',
  },
  {
    path: '/wisdom/purpose-of-life',
    top: '.page-hero__inner',
    content: '.wisdom-detail-content',
  },
  {
    path: '/daily-wisdom',
    top: '.page-hero__inner',
    content: '.daily-content',
  },
  { path: '/about', top: '.page-hero__inner', content: '.about-content' },
  { path: '/settings', top: '.page-hero__inner', content: '.settings-content' },
] as const;

test('homepage renders the cinematic GITA experience, ten Mahabharata artworks and 18 chapter markers', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/en');
  await expect(page.getByRole('heading', { level: 1 })).toContainText(
    'Discover the wisdom',
  );
  await expect(
    page.getByRole('link', { name: 'Explore the Bhagavad Gita' }).first(),
  ).toBeVisible();

  const carousel = page.getByRole('region', {
    name: 'Mahabharata story artwork',
  });
  await expect(carousel.locator('.hero-art')).toHaveAttribute(
    'alt',
    /Krishna counsels Arjuna/,
  );
  await expect(carousel.locator('.artwork-dot')).toHaveCount(10);
  await expect(page.locator('.chapter-progression a')).toHaveCount(18);
  await expect(
    page.getByText('Publication note:', { exact: false }),
  ).toBeVisible();
});

test('Mahabharata artwork controls support manual navigation and pause autoplay', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/en');
  const carousel = page.getByRole('region', {
    name: 'Mahabharata story artwork',
  });
  const artwork = carousel.locator('.hero-art');
  const playback = carousel.locator('.play-control');

  await expect(playback).toHaveAttribute('aria-pressed', 'true');
  const next = carousel.getByRole('button', { name: 'Next' });
  await next.focus();
  await expect(playback).toHaveAttribute('aria-pressed', 'false');
  await next.click();
  await expect(artwork).toHaveAttribute('alt', /Vishvarupa/);
  await expect(carousel.locator('.art-caption')).toContainText('Viśvarūpa');

  await carousel
    .getByRole('button', { name: 'Mahabharata story artwork 10' })
    .click();
  await expect(artwork).toHaveAttribute('alt', /Yudhishthira is crowned/);
  await expect(carousel.locator('.artwork-dot').nth(9)).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await playback.click();
  await expect(playback).toHaveAttribute('aria-pressed', 'true');
});

test('Mahabharata artwork carousel leaves automatic rotation off for reduced-motion users', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/en');
  const carousel = page.getByRole('region', {
    name: 'Mahabharata story artwork',
  });
  await expect(carousel.locator('.play-control')).toHaveAttribute(
    'aria-pressed',
    'false',
  );
});

test('Mahabharata carousel controls stay clear of floating music on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/en');
  const layout = await page.evaluate(() => {
    const controls = document
      .querySelector('.artwork-controls')
      ?.getBoundingClientRect();
    const music = document
      .querySelector('.ambient-music')
      ?.getBoundingClientRect();
    if (!controls || !music) {
      return {
        overlap: true,
        scrollWidth: document.documentElement.scrollWidth,
      };
    }
    const overlap =
      controls.left < music.right &&
      controls.right > music.left &&
      controls.top < music.bottom &&
      controls.bottom > music.top;
    return {
      overlap,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
  expect(layout.scrollWidth).toBe(390);
  expect(layout.overlap).toBe(false);
});

test('Mahabharata artwork descriptions and carousel controls follow the selected language', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/te');
  const carousel = page.getByRole('region', {
    name: 'మహాభారత కథా చిత్రాలు',
  });
  await expect(carousel.locator('.hero-art')).toHaveAttribute(
    'alt',
    'ఉషోదయంలో కురుక్షేత్ర రథంపై కృష్ణుడు అర్జునునికి ఉపదేశం చేస్తున్నాడు.',
  );
  await expect(carousel.locator('.hero-art')).toHaveAttribute('lang', 'te');
  await expect(carousel.getByRole('button', { name: 'మునుపటి' })).toBeVisible();
  await expect(carousel.locator('.play-control')).toHaveAttribute(
    'aria-label',
    'చిత్ర ప్రదర్శనను మళ్లీ ప్రారంభించండి',
  );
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
    await expect(page.locator('html')).toHaveAttribute(
      'data-theme',
      /^(light|dark)$/,
    );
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

test('complete draft word-meaning bundles render only as clearly labelled provisional content', async ({ page }) => {
  await page.goto('/en/gita/chapter-2/verse-47');
  const wordMeaningSection = page.locator('.draft-word-section');
  await expect(
    wordMeaningSection.getByRole('heading', { name: 'Word-by-word meaning', level: 2 }),
  ).toBeVisible();
  await expect(wordMeaningSection.locator('.review-badge')).toContainText(
    'AI-assisted draft · Pending review',
  );
  await expect(wordMeaningSection.locator('.word-list li').first()).toBeVisible();
  await expect(wordMeaningSection.locator('.draft-notice')).toContainText(
    'have not been linguistically or rights reviewed',
  );
  await expect(wordMeaningSection.locator('.status')).toHaveCount(0);
});

test('simple explanation renders exactly one heading', async ({ page }) => {
  await page.goto('/en/gita/chapter-1/verse-1');
  await expect(
    page.getByRole('heading', { name: 'Simple explanation', level: 2 }),
  ).toHaveCount(1);
  await expect(page.locator('.explanation-section')).toHaveCount(1);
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
      const ambientMusic = document.querySelector('.ambient-music');
      if (!ambientMusic) throw new Error('Missing ambient music control');
      const ambientStyle = getComputedStyle(ambientMusic);

      return {
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
        hero: rect('.community-hero'),
        content: rect('.community-content'),
        notice: rect('.notice-bar'),
        compare: rect('.compare-panel'),
        contribution: rect('.contribution-grid'),
        account: rect('.account-panel'),
        suggestions: rect('.suggestions-panel'),
        form: rect('.reference-form'),
        comparisonGuidance: rect('.comparison-guidance'),
        chapterInput: rect('.reference-form label:nth-child(1) input'),
        verseInput: rect('.reference-form label:nth-child(2) input'),
        compareButton: rect('.reference-form .button'),
        compareHeading: rect('.compare-panel .panel-heading'),
        accountHeading: rect('.account-panel .panel-heading'),
        accountIntro: rect('.account-panel > .subtle-copy'),
        suggestionsHeading: rect('.suggestions-panel .panel-heading'),
        suggestionsIntro: rect('.suggestions-panel > .empty-state'),
        ambientMusic: rect('.ambient-music'),
        ambientPosition: ambientStyle.position,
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
  expect(desktop.ambientPosition).toBe('fixed');
  expect(
    desktop.viewportHeight - desktop.ambientMusic.bottom,
  ).toBeGreaterThan(0);
  expect(
    desktop.viewportHeight - desktop.ambientMusic.bottom,
  ).toBeLessThan(32);
  expect(desktop.form.top - desktop.compareHeading.bottom).toBeGreaterThanOrEqual(
    27,
  );
  expect(
    desktop.comparisonGuidance.top - desktop.form.bottom,
  ).toBeGreaterThanOrEqual(17);
  expect(
    desktop.accountIntro.top - desktop.accountHeading.bottom,
  ).toBeGreaterThanOrEqual(19);
  expect(
    desktop.suggestionsIntro.top - desktop.suggestionsHeading.bottom,
  ).toBeGreaterThanOrEqual(19);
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
  expect(overlaps(desktop.ambientMusic, desktop.hero)).toBe(false);

  await page.setViewportSize({ width: 390, height: 844 });
  const mobile = await readLayout();
  expect(mobile.scrollWidth).toBe(mobile.viewportWidth);
  expect(mobile.ambientPosition).toBe('fixed');
  expect(
    mobile.viewportHeight - mobile.ambientMusic.bottom,
  ).toBeGreaterThan(0);
  expect(
    mobile.viewportHeight - mobile.ambientMusic.bottom,
  ).toBeLessThan(32);
  expect(mobile.form.top - mobile.compareHeading.bottom).toBeGreaterThanOrEqual(
    27,
  );
  expect(
    mobile.comparisonGuidance.top - mobile.form.bottom,
  ).toBeGreaterThanOrEqual(17);
  expect(
    mobile.accountIntro.top - mobile.accountHeading.bottom,
  ).toBeGreaterThanOrEqual(19);
  expect(
    mobile.suggestionsIntro.top - mobile.suggestionsHeading.bottom,
  ).toBeGreaterThanOrEqual(19);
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
  expect(overlaps(mobile.ambientMusic, mobile.hero)).toBe(false);
});

test('localized community hero text clears the music player and panels keep consistent spacing', async ({
  page,
}) => {
  test.setTimeout(120_000);

  for (const locale of localizedLocales) {
    const path = `/${locale}/community`;
    const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
    expect(response?.status(), `${path} should load successfully`).toBe(200);
    await expect(page.locator('main')).toBeVisible();
    await page.evaluate(async () => {
      await document.fonts.ready;
    });

    for (const width of communityResponsiveWidths) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(
        () =>
          new Promise<void>((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
      );
      const layout = await page.evaluate(() => {
        const readBox = (selector: string) => {
          const element = document.querySelector(selector);
          if (!element) throw new Error(`Missing layout element: ${selector}`);
          const { left, right, top, bottom } = element.getBoundingClientRect();
          return { left, right, top, bottom };
        };
        const overlapsAudio = (selector: string) => {
          const element = document.querySelector(selector);
          const player = document.querySelector('.ambient-music');
          if (!element || !player) return false;
          const playerBounds = player.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(element);
          return [...range.getClientRects()].some(
            (bounds) =>
              bounds.left < playerBounds.right &&
              bounds.right > playerBounds.left &&
              bounds.top < playerBounds.bottom &&
              bounds.bottom > playerBounds.top,
          );
        };
        const player = document.querySelector('.ambient-music');
        if (!player) throw new Error('Missing ambient music control');

        return {
          viewportWidth: window.innerWidth,
          scrollWidth: document.documentElement.scrollWidth,
          playerPosition: getComputedStyle(player).position,
          playerBottomGap:
            window.innerHeight - player.getBoundingClientRect().bottom,
          eyebrowOverlap: overlapsAudio('.community-hero .page-hero__eyebrow'),
          titleOverlap: overlapsAudio('.community-hero h1'),
          descriptionOverlap: overlapsAudio(
            '.community-hero .page-hero__description',
          ),
          compareGap:
            readBox('.reference-form').top -
            readBox('.compare-panel .panel-heading').bottom,
          guidanceGap:
            readBox('.comparison-guidance').top -
            readBox('.reference-form').bottom,
          accountGap:
            readBox('.account-panel > .subtle-copy').top -
            readBox('.account-panel .panel-heading').bottom,
          suggestionsGap:
            readBox('.suggestions-panel > .empty-state').top -
            readBox('.suggestions-panel .panel-heading').bottom,
        };
      });
      const description = `${path} at ${width}px`;

      expect(layout.scrollWidth, `${description} should not overflow`).toBe(
        layout.viewportWidth,
      );
      expect(layout.playerPosition, `${description} player placement`).toBe(
        'fixed',
      );
      expect(
        layout.playerBottomGap,
        `${description} player bottom spacing`,
      ).toBeGreaterThan(0);
      expect(
        layout.playerBottomGap,
        `${description} player bottom spacing`,
      ).toBeLessThan(32);
      expect(
        layout.eyebrowOverlap,
        `${description} eyebrow should clear the player`,
      ).toBe(false);
      expect(
        layout.titleOverlap,
        `${description} title should clear the player`,
      ).toBe(false);
      expect(
        layout.descriptionOverlap,
        `${description} description should clear the player`,
      ).toBe(false);
      expect(
        layout.compareGap,
        `${description} compare form spacing`,
      ).toBeGreaterThanOrEqual(27);
      expect(
        layout.guidanceGap,
        `${description} comparison guidance spacing`,
      ).toBeGreaterThanOrEqual(17);
      expect(
        layout.accountGap,
        `${description} account intro spacing`,
      ).toBeGreaterThanOrEqual(19);
      expect(
        layout.suggestionsGap,
        `${description} private-submissions spacing`,
      ).toBeGreaterThanOrEqual(19);
    }
  }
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
  await expect(page.locator('html')).toHaveAttribute(
    'data-theme',
    /^(light|dark)$/,
  );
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

test('My GITA keeps private notes and reading progress local and offers only published learning steps', async ({ page }) => {
  await page.goto('/en/gita/chapter-2');
  const completeChapter = page.getByRole('button', { name: 'Mark chapter complete' });
  await expect(completeChapter).toBeVisible();
  await completeChapter.click();
  await expect(page.getByRole('button', { name: 'Return to in-progress' })).toBeVisible();

  await page.goto('/en/gita/chapter-2/verse-47');
  const privateThought = 'Keep a moment for steady-minded action.';
  await page.getByRole('textbox', { name: 'For reflection' }).fill(privateThought);
  await page.getByRole('button', { name: 'Save reflection' }).click();
  await expect(page.locator('.reflection-card .saved-status')).toContainText('Saved');
  await expect(page.locator('.reflection-card')).toContainText(
    'Private data stays on this device and is never sent to GITA AI or analytics.',
  );

  await page.goto('/en/my-gita/notes');
  await expect(page.getByText(privateThought, { exact: true })).toBeVisible();
  await expect(page.locator('.privacy-note')).toContainText('never sent to GITA AI or analytics');

  await page.goto('/en/my-gita/reading-progress');
  await expect(page.locator('.progress-heading')).toContainText('1/18');
  await expect(page.getByRole('link', { name: /Chapter 2/ }).first()).toBeVisible();

  await page.goto('/en/learn');
  await expect(page.locator('.paths-section').getByRole('heading', { name: 'Learning paths' })).toBeVisible();
  await expect(page.locator('.path-card')).toHaveCount(5);
  await expect(page.locator('.path-steps li')).toHaveCount(0);
  await expect(page.locator('.no-steps')).toHaveCount(5);
  await expect(page.getByRole('button', { name: 'Start path' })).toHaveCount(0);

  await page.goto('/en/my-gita');
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Delete local data' }).click();
  await expect(page.locator('.data-controls .status')).toContainText('Your local reading data has been deleted.');
  await page.goto('/en/my-gita/notes');
  await expect(page.getByText(privateThought, { exact: true })).toHaveCount(0);
  await expect(page.locator('.note-list')).toHaveCount(0);
});

test('mobile navigation is operable by touch and Escape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/en');
  await expect(page.locator('html')).toHaveAttribute(
    'data-theme',
    /^(light|dark)$/,
  );
  const menuButton = page.getByRole('button', { name: 'Open navigation menu' });
  await menuButton.click();
  await expect(page.locator('#mobile-navigation')).toBeVisible();
  const closeButton = page.getByRole('button', { name: 'Close' });
  await expect(closeButton).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('#mobile-navigation')).toHaveCount(0);
  await expect(menuButton).toBeFocused();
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

test('localized wisdom, daily wisdom, about, and settings pages stay aligned at responsive widths', async ({
  page,
}) => {
  // This covers 66 localized pages at four viewport widths each.
  test.setTimeout(360_000);
  await page.setViewportSize({ width: 1440, height: 900 });

  for (const locale of localizedLocales) {
    for (const route of localizedLayoutRoutes) {
      const path = `/${locale}${route.path}`;
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(response?.status(), `${path} should load successfully`).toBe(200);
      await expect(page.locator('main')).toBeVisible();
      await page.evaluate(async () => {
        await document.fonts.ready;
      });

      for (const width of localizedAlignmentWidths) {
        await page.setViewportSize({ width, height: 900 });
        const layout = await page.evaluate(
          ({ topSelector, contentSelector }) => {
            const readBox = (selector: string) => {
              const element = document.querySelector(selector);
              if (!element) throw new Error(`Missing layout element: ${selector}`);
              const { left, right } = element.getBoundingClientRect();
              return { left, right };
            };
            const overlapsAudio = (selector: string) => {
              const target = document.querySelector(selector);
              const audio = document.querySelector('.ambient-music');
              if (!target || !audio) return false;
              const audioBounds = audio.getBoundingClientRect();
              const range = document.createRange();
              range.selectNodeContents(target);
              return [...range.getClientRects()].some(
                (bounds) =>
                  bounds.left < audioBounds.right &&
                  bounds.right > audioBounds.left &&
                  bounds.top < audioBounds.bottom &&
                  bounds.bottom > audioBounds.top,
              );
            };
            const archive = document.querySelector('.archive-filter');
            const archiveBounds = archive?.getBoundingClientRect();
            const dateBounds = archive
              ?.querySelector('input')
              ?.getBoundingClientRect();
            const buttonBounds = archive
              ?.querySelector('button')
              ?.getBoundingClientRect();
            const audioElement = document.querySelector('.ambient-music');
            const audioStyle = audioElement
              ? getComputedStyle(audioElement)
              : null;
            const scrollWidth = document.documentElement.scrollWidth;
            const overflowingElements =
              scrollWidth > window.innerWidth
                ? [...document.querySelectorAll('body *')]
                    .map((element) => {
                      const bounds = element.getBoundingClientRect();
                      return {
                        tag: element.tagName.toLowerCase(),
                        className:
                          typeof element.className === 'string'
                            ? element.className
                            : '',
                        left: Math.round(bounds.left),
                        right: Math.round(bounds.right),
                        width: Math.round(bounds.width),
                        scrollWidth: element.scrollWidth,
                        style: element.getAttribute('style'),
                        text: (element.textContent ?? '').trim().slice(0, 80),
                        href:
                          element instanceof HTMLAnchorElement ? element.href : '',
                        parent:
                          element.parentElement?.outerHTML.slice(0, 700) ?? '',
                      };
                    })
                    .filter(
                      (element) =>
                        element.right > window.innerWidth + 1 || element.left < -1,
                    )
                    .slice(0, 12)
                : [];

            return {
              viewportWidth: window.innerWidth,
              scrollWidth,
              overflowingElements,
              top: readBox(topSelector),
              content: readBox(contentSelector),
              heroAudioOverlap: overlapsAudio('.page-hero__eyebrow'),
              breadcrumbAudioOverlap: overlapsAudio('.breadcrumb'),
              audioPosition: audioStyle?.position ?? null,
              audioBottomGap: audioElement
                ? window.innerHeight -
                  audioElement.getBoundingClientRect().bottom
                : Number.NaN,
              archiveFilterFits:
                !archive ||
                Boolean(
                  archiveBounds &&
                    dateBounds &&
                    buttonBounds &&
                    dateBounds.left >= archiveBounds.left &&
                    dateBounds.right <= archiveBounds.right &&
                    buttonBounds.left >= archiveBounds.left &&
                    buttonBounds.right <= archiveBounds.right &&
                    dateBounds.right <= buttonBounds.left,
                ),
            };
          },
          { topSelector: route.top, contentSelector: route.content },
        );
        const description = `${path} at ${width}px`;

        expect(
          layout.scrollWidth,
          `${description} should not overflow: ${JSON.stringify(layout.overflowingElements)}`,
        ).toBe(layout.viewportWidth);
        expect(
          layout.audioPosition,
          `${description} should keep music fixed to the viewport`,
        ).toBe('fixed');
        expect(
          layout.audioBottomGap,
          `${description} music should retain its viewport-bottom offset`,
        ).toBeGreaterThan(0);
        expect(layout.audioBottomGap).toBeLessThanOrEqual(32);
        expect(
          Math.abs(layout.top.left - layout.content.left),
          `${description} should align its leading edges`,
        ).toBeLessThanOrEqual(1);
        expect(
          Math.abs(layout.top.right - layout.content.right),
          `${description} should align its trailing edges`,
        ).toBeLessThanOrEqual(1);
        expect(
          layout.heroAudioOverlap,
          `${description} hero eyebrow should clear the audio control`,
        ).toBe(false);
        expect(
          layout.breadcrumbAudioOverlap,
          `${description} breadcrumb should clear the audio control`,
        ).toBe(false);
        if (route.path === '/daily-wisdom') {
          expect(
            layout.archiveFilterFits,
            `${description} archive controls should fit without overlapping`,
          ).toBe(true);
        }
      }
    }
  }
});

test('daily wisdom safely handles unavailable content without browser or CSP errors', async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const policyViolations: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  await page.addInitScript(() => {
    window.addEventListener('securitypolicyviolation', (event) => {
      const violation = event as SecurityPolicyViolationEvent;
      const target = violation.target instanceof HTMLElement
        ? violation.target.outerHTML.slice(0, 500)
        : String(violation.target);
      const inlineStyles = [...document.querySelectorAll<HTMLElement>('[style]')]
        .map((element) => element.outerHTML.slice(0, 400));
      const list = (window as Window & { __cspViolations?: string[] }).__cspViolations ?? [];
      list.push(JSON.stringify({
        directive: violation.violatedDirective,
        blockedURI: violation.blockedURI,
        sourceFile: violation.sourceFile,
        lineNumber: violation.lineNumber,
        sample: violation.sample,
        target,
        inlineStyles,
      }));
      (window as Window & { __cspViolations?: string[] }).__cspViolations = list;
    });
  });

  for (const route of ['/en/daily-wisdom', '/en/daily-wisdom?date=not-a-date', '/te/daily-wisdom']) {
    const response = await page.goto(route, { waitUntil: 'domcontentloaded' });
    expect(response?.status(), `${route} should render`).toBe(200);
    await expect(page.locator('main')).toBeVisible();
    await expect(page.locator('.daily-card')).toBeVisible();
  }

  const violations = await page.evaluate(
    () => (window as Window & { __cspViolations?: string[] }).__cspViolations ?? [],
  );
  policyViolations.push(...violations);
  expect(pageErrors).toEqual([]);
  expect(policyViolations).toEqual([]);
  expect(consoleErrors).toEqual([]);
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

test('reading text size controls stay aligned and do not overflow', async ({
  page,
}) => {
  await page.goto('/en/settings');

  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await page.evaluate(() => {
      const card = document.querySelector('.font-size-card');
      const controls = document.querySelector('.reading-size-controls');
      const sizeOptions = document.querySelector('.size-options');
      const fontControl = document.querySelector('.font-size-card .font-control');
      if (!card || !controls || !sizeOptions || !fontControl) {
        throw new Error('Missing reading text size controls');
      }
      const readBox = (element: Element) => {
        const box = element.getBoundingClientRect();
        return { left: box.left, right: box.right, top: box.top, bottom: box.bottom };
      };
      return {
        viewportWidth: window.innerWidth,
        scrollWidth: document.documentElement.scrollWidth,
        card: readBox(card),
        controls: readBox(controls),
        sizeOptions: readBox(sizeOptions),
        fontControl: readBox(fontControl),
        sizeButtonCount: sizeOptions.querySelectorAll('button').length,
      };
    });

    expect(layout.scrollWidth, `Settings at ${width}px should not overflow`).toBe(
      layout.viewportWidth,
    );
    expect(layout.sizeButtonCount).toBe(3);
    expect(layout.controls.left).toBeGreaterThanOrEqual(layout.card.left);
    expect(layout.controls.right).toBeLessThanOrEqual(layout.card.right);
    expect(layout.fontControl.right).toBeLessThanOrEqual(layout.card.right);
  }
});

test('dark mode darkens page surfaces and selected theme controls', async ({
  page,
}) => {
  await page.goto('/en/settings');
  await expect(page.locator('html')).toHaveAttribute(
    'data-theme',
    /^(light|dark)$/,
  );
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
  const reducedState = await page.evaluate(() => ({
    scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
    chapterReveal: document.querySelector('.chapters-section')?.getAttribute('data-motion-reveal'),
  }));
  expect(reducedState).toEqual({ scrollBehavior: 'auto', chapterReveal: null });
});

test('homepage reveals off-screen sections only when they approach the viewport', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/en');
  const chapters = page.locator('.chapters-section');
  await expect(chapters).toHaveAttribute('data-motion-reveal', 'waiting');
  await page.evaluate(() => {
    document.querySelector('.chapters-section')?.scrollIntoView({ block: 'start' });
  });
  await expect(chapters).toHaveAttribute('data-motion-reveal', 'visible');
});

test('saved reduced-motion setting disables homepage motion and smooth scrolling', async ({
  page,
}) => {
  await page.goto('/en/settings');
  await page.getByRole('checkbox', { name: /Reduce motion/ }).check();
  await expect(page.locator('html')).toHaveAttribute('data-reduced-motion', 'true');
  await page.goto('/en');
  const motionState = await page.evaluate(() => ({
    heroAnimation: getComputedStyle(document.querySelector('.hero-copy')!).animationName,
    scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
    chapterReveal: document.querySelector('.chapters-section')?.getAttribute('data-motion-reveal'),
  }));
  expect(motionState).toEqual({
    heroAnimation: 'none',
    scrollBehavior: 'auto',
    chapterReveal: null,
  });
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

test('verse page passes axe WCAG 2.2 AA automated checks', async ({ page }) => {
  await page.goto('/en/gita/chapter-2/verse-47');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    results.violations,
    JSON.stringify(results.violations, null, 2),
  ).toEqual([]);
});

test('chapter page passes axe WCAG 2.2 AA automated checks', async ({ page }) => {
  await page.goto('/en/gita/chapter-2');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    results.violations,
    JSON.stringify(results.violations, null, 2),
  ).toEqual([]);
});

test('sitemap lists every verse URL for every locale with a lastmod', async ({
  request,
}) => {
  const response = await request.get('/sitemap.xml');
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('application/xml');
  const body = await response.text();
  const verseUrls = body.match(/\/(?:en|te|hi|kn|ta|ml)\/gita\/chapter-\d+\/verse-\d+/g) ?? [];
  // 700 canonical references x 6 supported locales.
  expect(verseUrls).toHaveLength(4200);
  expect(new Set(verseUrls).size).toBe(4200);
  for (const locale of ['en', 'te', 'hi', 'kn', 'ta', 'ml']) {
    expect(body).toContain(`/${locale}/gita/chapter-2/verse-47`);
    expect(body).toContain(`/${locale}/gita/chapter-18/verse-78`);
  }
  const lastmods = body.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g) ?? [];
  expect(lastmods).toHaveLength(4200);
  // No verse beyond its chapter's count (chapter 2 has 72 verses).
  expect(body).not.toContain('/gita/chapter-2/verse-73');
  // Existing chapter entries are kept.
  expect(body).toContain('/en/gita/chapter-2</loc>');
  expect(body).toContain('/te/wisdom/category/emotions-and-resilience</loc>');
});

test('editorial desks fail closed without a configured session', async ({
  page,
}) => {
  // No EDITORIAL_SESSION_SECRET is set in the Playwright environment, so
  // both desks must refuse access instead of showing a queue or a form
  // that accepts a key. The authenticated journey itself needs a live
  // backend and seeded editorial accounts; see editorial-journey.spec.ts.
  for (const desk of ['/en/editorial/translations', '/en/editorial/community-suggestions']) {
    await page.goto(desk);
    await expect(
      page.getByRole('heading', { name: 'Editorial access is not configured' }),
    ).toBeVisible();
  }
});
