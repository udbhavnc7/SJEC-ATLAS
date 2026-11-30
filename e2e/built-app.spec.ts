import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const basePath = process.env.VITE_BASE_PATH ?? '/SJEC-ATLAS/';

test('Room 3502 deep link and assets work under the configured Pages base path with the legacy shell', async ({ page }) => {
  await page.addInitScript(() => window.sessionStorage.setItem('atlas-splash-seen', '1'));
  const response = await page.goto('place/plc-lab-3502');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('heading', { name: /CS01 \/ NoSQL \/ SSCD Lab/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Search' })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`${basePath.replaceAll('/', '\\/')}place\\/plc-lab-3502$`));

  const assetPaths = await page.locator('script[src], link[rel="stylesheet"][href]').evaluateAll((elements) =>
    elements
      .map((element) => element instanceof HTMLScriptElement ? element.src : (element as HTMLLinkElement).href)
      .map((url) => new URL(url).pathname)
      .filter((path) => path.includes('/assets/'))
  );
  expect(assetPaths.length).toBeGreaterThan(0);
  expect(assetPaths.every((path) => path.startsWith(basePath))).toBe(true);
});

test('captures the flagged v2 app shell visual baseline', async ({ page }, testInfo) => {
  testInfo.setTimeout(90_000);
  await page.addInitScript(() => window.sessionStorage.setItem('atlas-splash-seen', '1'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./?flags=ui_v2');
  await expect(page.getByTestId('atlas-v2-app-shell')).toBeVisible();
  await expect(page.getByTestId('atlas-v2-app-shell')).toHaveAttribute('data-app-mode', 'explore');
  await expect(page.locator('html')).toHaveAttribute('data-atlas-feature-flags', 'ui_v2');
  await expect(page.getByRole('link', { name: 'Explore' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Directory' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Walk' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Saved' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Use voice search' })).toBeDisabled();
  await expect(page.getByRole('searchbox', { name: 'Search campus places and rooms' })).toBeVisible();
  await expect(page.getByText('Loading 3D SJEC Campus…')).toBeHidden({ timeout: 20_000 });
  await page.evaluate(async () => document.fonts.ready);
  await page.screenshot({
    path: testInfo.outputPath('app-shell-v2.png'),
    animations: 'disabled',
  });
});

test('v2 shell chrome stays within the visible-control budget for each URL mode', async ({ page }) => {
  await page.addInitScript(() => window.sessionStorage.setItem('atlas-splash-seen', '1'));
  const cases = [
    { path: './?flags=ui_v2', mode: 'explore', max: 7 },
    { path: 'search?q=3502&flags=ui_v2', mode: 'searchResults', max: 4 },
    { path: 'saved?flags=ui_v2', mode: 'saved', max: 8 },
    { path: 'place/plc-lab-3502?flags=ui_v2', mode: 'placeSelected', max: 0 },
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
    await page.addInitScript(() => window.sessionStorage.setItem('atlas-splash-seen', '1'));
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
