import { expect, test } from '@playwright/test';

const basePath = process.env.VITE_BASE_PATH ?? '/SJEC-ATLAS/';

test('built app, feature flag override and deep link work under the configured Pages base path', async ({ page }) => {
  await page.addInitScript(() => window.sessionStorage.setItem('atlas-splash-seen', '1'));
  const response = await page.goto('./?flags=ui_v2');
  expect(response?.status()).toBe(200);
  await expect(page.getByRole('link', { name: 'Search' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-atlas-feature-flags', 'ui_v2');

  const assetPaths = await page.locator('script[src], link[rel="stylesheet"][href]').evaluateAll((elements) =>
    elements
      .map((element) => element instanceof HTMLScriptElement ? element.src : (element as HTMLLinkElement).href)
      .map((url) => new URL(url).pathname)
      .filter((path) => path.includes('/assets/'))
  );
  expect(assetPaths.length).toBeGreaterThan(0);
  expect(assetPaths.every((path) => path.startsWith(basePath))).toBe(true);

  await page.goto('place/plc-lab-3502');
  await expect(page.getByRole('heading', { name: /CS01 \/ NoSQL \/ SSCD Lab/ })).toBeVisible();
});

const screenshotViews = [
  { path: 'search', heading: 'Search SJEC', name: 'search' },
  { path: 'directory', heading: 'Campus Directory', name: 'directory' },
  { path: 'settings', heading: 'Settings', name: 'settings' },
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
