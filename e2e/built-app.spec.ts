import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const basePath = process.env.VITE_BASE_PATH ?? '/SJEC-ATLAS/';

test('Room 3502 deep link and assets work under the configured Pages base path with the legacy shell', async ({ page }) => {
  await page.addInitScript(() => window.sessionStorage.setItem('atlas-splash-seen', '1'));
  const response = await page.goto('place/plc-lab-3502?flags=-ui_v2');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: /CS01 \/ NoSQL \/ SSCD Lab/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Search' })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${basePath.replaceAll('/', '\\/')}place\\/plc-lab-3502\\?flags=-ui_v2$`));

  const assetPaths = await page.locator('script[src], link[rel="stylesheet"][href]').evaluateAll((elements) =>
    elements
      .map((element) => element instanceof HTMLScriptElement ? element.src : (element as HTMLLinkElement).href)
      .map((url) => new URL(url).pathname)
      .filter((path) => path.includes('/assets/'))
  );
  expect(assetPaths.length).toBeGreaterThan(0);
  expect(assetPaths.every((path) => path.startsWith(basePath))).toBe(true);
});

test('v2 shell chrome stays within the visible-control budget for each URL mode', async ({ page }) => {
  await page.addInitScript(() => {
    window.sessionStorage.setItem('atlas-splash-seen', '1');
    window.localStorage.setItem('atlas.v2.onboarding', JSON.stringify({ complete: true, preferredLanguage: 'en' }));
  });
  const cases = [
    { path: './?flags=ui_v2', mode: 'explore', max: 7 },
    { path: 'search?q=3502&flags=ui_v2', mode: 'searchResults', max: 4 },
    { path: 'saved?flags=ui_v2', mode: 'saved', max: 8 },
    { path: 'place/plc-lab-3502?flags=ui_v2', mode: 'placeSelected', max: 0 },
    { path: 'building/bld-ab3?floor=flr-ab3-5&room=rm-ab3-3502&flags=ui_v2', mode: 'buildingView', max: 0 },
    { path: './?directions=1&routeTo=node-ab3-rm-3502&flags=ui_v2', mode: 'routePreview', max: 0 },
    { path: 'walk?flags=ui_v2', mode: 'walkCompanion', max: 0 },
  ] as const;

  for (const item of cases) {
    await page.goto(item.path);
    await expect(page.getByTestId('atlas-v2-app-shell')).toHaveAttribute('data-app-mode', item.mode);
    const visibleChromeControls = await page
      .getByTestId('atlas-v2-shell-chrome')
      .locator('a:visible, button:visible, input:visible')
      .count();
    expect(visibleChromeControls, `${item.mode} shell controls`).toBeLessThanOrEqual(item.max);

    if (item.mode === 'walkCompanion') {
      const handle = page.getByRole('button', { name: 'Change sheet height, currently half' });
      const bounds = await handle.boundingBox();
      expect(bounds).not.toBeNull();
      await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
      await page.mouse.down();
      await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y - 20, { steps: 4 });
      await page.mouse.up();
      await expect(page.getByRole('button', { name: 'Change sheet height, currently full' })).toBeVisible();
    }
    if (item.mode === 'placeSelected') {
      await expect(page.getByRole('heading', { name: /CS01 \/ NoSQL \/ SSCD Lab/ })).toBeVisible();
    }
    if (item.mode === 'buildingView') {
      await expect(page.getByRole('heading', { name: 'Academic Block III' })).toBeVisible();
      await expect(page.getByRole('tab', { name: /Fifth Floor/ })).toHaveAttribute('aria-selected', 'true');
    }
  }
});

const screenshotViews = [
  { path: 'search', heading: 'Search SJEC', name: 'search' },
  { path: 'directory', heading: 'Campus Directory', name: 'directory' },
  { path: 'settings', heading: 'Settings', name: 'settings' },
  { path: 'dev/components?flags=ui_v2', heading: 'Design system component lab', name: 'components' },
  { path: 'dev/components?flags=ui_v2&theme=dark', heading: 'Design system component lab', name: 'components-dark' },
];

for (const view of screenshotViews) {
  test(`captures ${view.name} visual baseline artifact`, async ({ page }, testInfo) => {
    await page.addInitScript(() => {
      window.sessionStorage.setItem('atlas-splash-seen', '1');
      window.localStorage.setItem('atlas.v2.onboarding', JSON.stringify({ complete: true, preferredLanguage: 'en' }));
    });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(view.path);
    await expect(page.getByRole('heading', { name: view.heading, exact: true })).toBeVisible();
    await page.evaluate(async () => document.fonts.ready);
    await page.screenshot({
      path: testInfo.outputPath(`${view.name}.png`),
      fullPage: true,
      animations: 'disabled',
    });
  });
}

test('UI v2 components meet WCAG checks in light and dark themes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => window.sessionStorage.setItem('atlas-splash-seen', '1'));
  await page.goto('dev/components?flags=ui_v2');
  await expect(page.getByRole('heading', { name: 'Design system component lab' })).toBeVisible();

  for (const theme of ['light', 'dark'] as const) {
    await page.getByRole('button', { name: theme === 'light' ? /Light/ : /Dark/ }).click();
    await expect(page.getByTestId('atlas-v2-root')).toHaveAttribute('data-theme', theme);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect(results.violations, `${theme} theme: ${JSON.stringify(results.violations)}`).toEqual([]);
  }
});

test('long text fits all six language previews and preloads one active font', async ({ page }) => {
  await page.addInitScript(() => window.sessionStorage.setItem('atlas-splash-seen', '1'));
  await page.goto('dev/components?flags=ui_v2');
  const languagePicker = page.getByLabel('Preview language');
  const fontFamilies: Record<string, string> = {
    en: 'Noto Sans Variable',
    hi: 'Noto Sans Devanagari Variable',
    kn: 'Noto Sans Kannada Variable',
    tcy: 'Noto Sans Kannada Variable',
    kok: 'Noto Sans Kannada Variable',
    ml: 'Noto Sans Malayalam Variable',
  };

  for (const [code, family] of Object.entries(fontFamilies)) {
    await languagePicker.selectOption(code);
    await expect(page.getByTestId('atlas-v2-root')).toHaveAttribute('data-language', code);
    await expect(page.locator('link[data-atlas-v2-font-preload]')).toHaveAttribute('data-atlas-v2-font-preload', code);
    await page.evaluate(async () => document.fonts.ready);
    const metrics = await page.evaluate(() => {
      const root = document.querySelector<HTMLElement>('[data-testid="atlas-v2-root"]');
      const specimen = document.querySelector<HTMLElement>('[data-testid="language-specimen"]');
      return {
        viewportWidth: window.innerWidth,
        pageWidth: document.documentElement.scrollWidth,
        specimenWidth: specimen?.clientWidth ?? 0,
        specimenScrollWidth: specimen?.scrollWidth ?? 0,
        chipScrollHeight: document.querySelector<HTMLElement>('[data-testid="language-chip"]')?.scrollHeight ?? 0,
        chipHeight: document.querySelector<HTMLElement>('[data-testid="language-chip"]')?.clientHeight ?? 0,
        buttonScrollHeight: document.querySelector<HTMLElement>('[data-testid="language-button"]')?.scrollHeight ?? 0,
        buttonHeight: document.querySelector<HTMLElement>('[data-testid="language-button"]')?.clientHeight ?? 0,
        fontFamily: specimen ? getComputedStyle(specimen).fontFamily : '',
        preloadCount: document.querySelectorAll('link[data-atlas-v2-font-preload]').length,
        rootWidth: root?.clientWidth ?? 0,
      };
    });
    expect(metrics.pageWidth).toBeLessThanOrEqual(metrics.viewportWidth);
    expect(metrics.specimenScrollWidth).toBeLessThanOrEqual(metrics.specimenWidth);
    expect(metrics.chipScrollHeight).toBeLessThanOrEqual(metrics.chipHeight);
    expect(metrics.buttonScrollHeight).toBeLessThanOrEqual(metrics.buttonHeight);
    expect(metrics.fontFamily).toContain(family);
    expect(metrics.preloadCount).toBe(1);
  }
});

test('language-first onboarding saves a preferred language before entering the map', async ({ page }) => {
  await page.addInitScript(() => window.sessionStorage.setItem('atlas-splash-seen', '1'));
  await page.goto('saved');
  const onboarding = page.getByRole('dialog', { name: 'Choose your preferred language' });
  await expect(onboarding).toBeVisible();
  const kannadaChoice = onboarding.getByRole('button', { name: /ಕನ್ನಡ/ });
  await kannadaChoice.click();
  await expect(kannadaChoice).toHaveAttribute('aria-pressed', 'true');
  const currentUrl = page.url();
  await onboarding.getByRole('button', { name: 'Continue to campus map' }).click();
  await expect(onboarding).toBeHidden();
  await expect(page.getByTestId('atlas-v2-app-shell')).toHaveAttribute('data-app-mode', 'saved');
  const savedPreference = await page.evaluate(() => localStorage.getItem('atlas.v2.onboarding'));
  expect(savedPreference).not.toBeNull();
  expect(JSON.parse(savedPreference!)).toEqual({ complete: true, preferredLanguage: 'kn' });
  expect(await page.evaluate(() => localStorage.getItem('atlas-directions-language'))).toBe('kn');
  expect(await page.evaluate(() => localStorage.getItem('atlas.v2.locale'))).toBe('kn');
  expect(page.url()).toBe(currentUrl);
  await expect(page.getByTestId('atlas-v2-primary-nav').getByText('ಅನ್ವೇಷಿಸಿ')).toBeVisible();
  await expect(page.getByTestId('locale-use-indicator')).toContainText('ಕನ್ನಡ');
});

test('directory shell search filters in place and can be cleared', async ({ page }) => {
  await page.addInitScript(() => {
    window.sessionStorage.setItem('atlas-splash-seen', '1');
    window.localStorage.setItem('atlas.v2.onboarding', JSON.stringify({ complete: true, preferredLanguage: 'en' }));
  });
  await page.goto('directory');
  const search = page.getByRole('searchbox', { name: 'Search campus places and rooms' });
  await search.fill('Lassi');
  await search.press('Enter');
  await expect(page).toHaveURL(/directory\?q=Lassi/);
  await expect(page.getByText('Lassi Cafe', { exact: true })).toBeVisible();
  await expect(page.getByText('Prerana Hall', { exact: true })).toBeHidden();

  await search.fill('');
  await search.press('Enter');
  await expect(page).toHaveURL(/directory$/);
  await expect(page.getByText('Prerana Hall', { exact: true })).toBeVisible();
});

test('preferred directions language can be changed later in Settings', async ({ page }) => {
  await page.addInitScript(() => {
    window.sessionStorage.setItem('atlas-splash-seen', '1');
    window.localStorage.setItem('atlas.v2.onboarding', JSON.stringify({ complete: true, preferredLanguage: 'en' }));
  });
  await page.goto('saved');
  await page.getByRole('link', { name: 'Open settings' }).click();
  const currentUrl = page.url();
  await page.getByLabel('Preferred interface and directions language').selectOption('ml');
  await expect(page.getByTestId('atlas-v2-app-shell')).toHaveAttribute('data-locale', 'ml');
  await expect(page.getByRole('heading', { name: 'ക്രമീകരണങ്ങൾ', exact: true })).toBeVisible();
  expect(page.url()).toBe(currentUrl);
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('atlas.v2.onboarding'))) ?? '{}'))
    .toEqual({ complete: true, preferredLanguage: 'ml' });
  expect(await page.evaluate(() => localStorage.getItem('atlas-directions-language'))).toBe('ml');
});

test('offline notice appears and clears with browser connectivity', async ({ page }) => {
  await page.addInitScript(() => {
    window.sessionStorage.setItem('atlas-splash-seen', '1');
    window.localStorage.setItem('atlas.v2.onboarding', JSON.stringify({ complete: true, preferredLanguage: 'en' }));
  });
  await page.goto('saved');
  await expect(page.getByRole('heading', { name: 'Saved & Recent' })).toBeVisible({ timeout: 15_000 });
  await page.context().setOffline(true);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await expect(page.getByText('Offline — cached campus information remains available; live services may be limited.'))
    .toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.context().setOffline(false);
  await expect(page.getByText('Offline — cached campus information remains available; live services may be limited.'))
    .toBeHidden();
});

test('voice NLU confirms a canonical route and logs an opt-in phrase report locally', async ({ page }, testInfo) => {
  const transcript = 'Take me from the Admin Block main entrance to Sanjosh Hall';
  await page.addInitScript((spoken) => {
    window.sessionStorage.setItem('atlas-splash-seen', '1');
    window.localStorage.setItem('atlas.v2.onboarding', JSON.stringify({ complete: true, preferredLanguage: 'en' }));
    window.localStorage.setItem('atlas.voice.disclosure.v1', 'accepted');
    class FakeSpeechRecognition {
      lang = 'en-IN';
      continuous = false;
      interimResults = true;
      maxAlternatives = 1;
      onresult: ((event: unknown) => void) | null = null;
      onerror: ((event: { error: string }) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        window.setTimeout(() => {
          this.onresult?.({
            resultIndex: 0,
            results: [{ 0: { transcript: spoken, confidence: 0.96 }, isFinal: true }],
          });
          window.setTimeout(() => this.onend?.(), 10);
        }, 30);
      }
      stop() { this.onend?.(); }
      abort() { /* no-op */ }
    }
    (window as unknown as { SpeechRecognition: typeof FakeSpeechRecognition }).SpeechRecognition = FakeSpeechRecognition;
  }, transcript);

  await page.goto('search?flags=ui_v2,voice');
  await expect(page.getByRole('heading', { name: 'Search SJEC', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Start voice input' }).click();

  const card = page.getByRole('region', { name: 'Directions' });
  await expect(card.getByRole('heading', { name: 'Directions', exact: true })).toBeVisible();
  await expect(card.getByText('Administrative Block', { exact: true })).toBeVisible();
  await expect(card.getByText('Sanjosh Hall', { exact: true })).toBeVisible();
  await expect(card.getByText(/Shall I start\?/)).toBeVisible();

  await card.getByRole('button', { name: 'Report a wrong phrase' }).click();
  await expect(card.getByRole('button', { name: 'Saved on this device' })).toBeVisible();
  const reports = await page.evaluate(() => JSON.parse(localStorage.getItem('atlas.voice.wrongPhrases.v1') ?? '[]'));
  expect(reports).toHaveLength(1);
  expect(reports[0].transcript).toBe(transcript);

  await page.evaluate(async () => document.fonts.ready);
  await page.screenshot({ path: testInfo.outputPath('voice-nlu.png'), fullPage: true, animations: 'disabled' });

  await card.getByRole('button', { name: 'Start Navigation' }).click();
  await expect(page).toHaveURL(/directions=1/);
  await expect(page).toHaveURL(/routeFrom=node-admin-main-ent/);
  await expect(page).toHaveURL(/routeTo=node-admin-sanjosh-hall/);

  await page.goto('settings?flags=ui_v2,voice');
  await expect(page.getByRole('heading', { name: 'Voice phrase reports', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Export reports' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Clear reports' })).toBeVisible();
});

test('captures the language-first onboarding visual baseline', async ({ page }, testInfo) => {
  await page.addInitScript(() => window.sessionStorage.setItem('atlas-splash-seen', '1'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('saved');
  const onboarding = page.getByRole('dialog', { name: 'Choose your preferred language' });
  await expect(onboarding).toBeVisible();
  const continueButton = onboarding.getByRole('button', { name: 'Continue to campus map' });
  await expect(continueButton).toBeVisible();
  expect(await continueButton.evaluate((element) => element.getBoundingClientRect().bottom))
    .toBeLessThanOrEqual(await page.evaluate(() => window.innerHeight));
  await page.evaluate(async () => document.fonts.ready);
  await page.screenshot({
    path: testInfo.outputPath('onboarding.png'),
    fullPage: true,
    animations: 'disabled',
  });
});

test('walk-with-me companion advances with mocked voice/TTS, switches language mid-route, and resumes after refresh', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    window.sessionStorage.setItem('atlas-splash-seen', '1');
    window.localStorage.setItem('atlas.v2.onboarding', JSON.stringify({ complete: true, preferredLanguage: 'en' }));
    window.localStorage.setItem('atlas.voice.disclosure.v1', 'accepted');

    const win = window as unknown as {
      __walkSpoken: string[];
      SpeechRecognition: unknown;
      SpeechSynthesisUtterance: unknown;
    };
    win.__walkSpoken = [];
    if (!window.sessionStorage.getItem('__walkTranscripts')) {
      window.sessionStorage.setItem('__walkTranscripts', JSON.stringify(['next', 'switch to Kannada', 'next']));
    }

    class FakeUtterance {
      text: string;
      lang = 'en-IN';
      rate = 1;
      voice: unknown = null;
      onend: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(text: string) { this.text = text; }
    }
    win.SpeechSynthesisUtterance = FakeUtterance;

    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        getVoices: () => [
          { lang: 'en-IN', name: 'English India', localService: true },
          { lang: 'kn-IN', name: 'Kannada India', localService: true },
        ],
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        speak: (utterance: FakeUtterance) => {
          win.__walkSpoken.push(utterance.text);
          window.setTimeout(() => utterance.onend?.(), 10);
        },
        cancel: () => undefined,
        pause: () => undefined,
        resume: () => undefined,
      },
    });

    class FakeSpeechRecognition {
      lang = 'en-IN';
      continuous = false;
      interimResults = true;
      maxAlternatives = 1;
      onresult: ((event: unknown) => void) | null = null;
      onerror: ((event: { error: string }) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        const queue = JSON.parse(window.sessionStorage.getItem('__walkTranscripts') ?? '[]') as string[];
        const spoken = queue.shift() ?? 'repeat';
        window.sessionStorage.setItem('__walkTranscripts', JSON.stringify(queue));
        window.setTimeout(() => {
          this.onresult?.({
            resultIndex: 0,
            results: [{ 0: { transcript: spoken, confidence: 0.95 }, isFinal: true }],
          });
          window.setTimeout(() => this.onend?.(), 10);
        }, 20);
      }
      stop() { this.onend?.(); }
      abort() { /* no-op */ }
    }
    win.SpeechRecognition = FakeSpeechRecognition;
  });

  await page.goto('walk?from=node-admin-main-ent&to=node-admin-sanjosh-hall&flags=ui_v2,walk_mode,voice');
  await expect(page.getByRole('heading', { name: 'Walk with me', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Start walking' }).click();

  await expect(page.getByText('Step 1 of 3')).toBeVisible();
  await expect(page.getByText(/Enter the Administrative Block/)).toBeVisible();

  // Voice "next" advances to Step 2 and confirms position.
  await page.getByRole('button', { name: /Speak command/ }).click();
  await expect(page.getByText('Step 2 of 3')).toBeVisible();
  await expect(page.getByText('Location confirmed')).toBeVisible();

  // Refresh the page and verify session resumes at Step 2 of 3.
  await page.reload();
  await expect(page.getByText('Step 2 of 3')).toBeVisible();
  await expect(page.getByText('Location confirmed')).toBeVisible();

  // Voice "switch to Kannada" updates remaining instructions mid-route without resetting step.
  await page.getByRole('button', { name: /Speak command/ }).click();
  await expect(page.getByText(/Draft route text/)).toBeVisible();
  await expect(page.getByText('Step 2 of 3')).toBeVisible();

  await page.evaluate(async () => document.fonts.ready);
  await page.screenshot({ path: testInfo.outputPath('walk-active.png'), fullPage: true, animations: 'disabled' });

  // Voice "next" moves to Step 3 (final step), then touch Confirm arrival completes walk.
  await page.getByRole('button', { name: /Speak command/ }).click();
  await expect(page.getByText('Step 3 of 3')).toBeVisible();
  await page.getByRole('button', { name: 'Confirm arrival' }).click();
  await expect(page.getByRole('heading', { name: /You have reached Sanjosh Hall/ })).toBeVisible();

  const spokenCount = await page.evaluate(() => (window as unknown as { __walkSpoken: string[] }).__walkSpoken.length);
  expect(spokenCount).toBeGreaterThan(0);
});
