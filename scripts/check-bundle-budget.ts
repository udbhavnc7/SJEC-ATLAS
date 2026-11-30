import { readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { findBundleBudgetViolations, type BundleMetrics } from './lib/bundleBudget';

const assetsDir = join(process.cwd(), 'dist', 'assets');
if (!statSync(assetsDir, { throwIfNoEntry: false })) {
  console.error('dist/assets is missing. Run npm run build before checking bundle budgets.');
  process.exitCode = 1;
} else {
  const assets = readdirSync(assetsDir)
    .filter((name) => /\.(?:js|css)$/.test(name))
    .map((name) => ({ name, path: join(assetsDir, name), bytes: readFileSync(join(assetsDir, name)) }));
  const select = (pattern: RegExp) => assets.filter((asset) => pattern.test(asset.name));
  const total = (items: typeof assets, gzip: boolean) => items.reduce(
    (sum, asset) => sum + (gzip ? gzipSync(asset.bytes).byteLength : asset.bytes.byteLength),
    0
  );
  const exactlyOne = (pattern: RegExp, label: string) => {
    const matches = select(pattern);
    if (matches.length !== 1) throw new Error(`Expected one ${label} chunk, found ${matches.length}.`);
    return matches;
  };

  try {
    const entry = exactlyOne(/^index-.*\.js$/, 'app entry');
    const search = exactlyOne(/^Search-.*\.js$/, 'Search');
    const mapLibre = exactlyOne(/^maplibre-gl-.*\.js$/, 'MapLibre');
    const three = exactlyOne(/^three\.module-.*\.js$/, 'Three.js');
    const jsAssets = select(/\.js$/);
    const cssAssets = select(/\.css$/);
    const metrics: BundleMetrics = {
      entryJsGzipBytes: total(entry, true),
      searchJsGzipBytes: total(search, true),
      mapLibreJsGzipBytes: total(mapLibre, true),
      threeJsGzipBytes: total(three, true),
      allJsGzipBytes: total(jsAssets, true),
      allJsRawBytes: total(jsAssets, false),
      allCssGzipBytes: total(cssAssets, true),
    };
    const budgets = JSON.parse(readFileSync(join(process.cwd(), 'scripts', 'bundle-budget.json'), 'utf8')) as BundleMetrics;
    const violations = findBundleBudgetViolations(metrics, budgets);
    for (const [metric, value] of Object.entries(metrics)) {
      console.log(`${metric}: ${value} / ${budgets[metric as keyof BundleMetrics]} bytes`);
    }
    if (violations.length > 0) {
      console.error(`Bundle budgets failed:\n${violations.join('\n')}`);
      process.exitCode = 1;
    } else {
      console.log('Bundle budgets passed.');
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
