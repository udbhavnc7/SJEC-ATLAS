import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { findFictionalTrueMarkers, findLayoutFixtureMarkers } from './lib/fictionalDataGuard';

const DATA_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.json', '.yaml', '.yml']);
const BUILD_EXTENSIONS = new Set(['.js', '.html', '.json', '.css', '.webmanifest', '.map']);
const violations: string[] = [];
const layoutFixtureViolations: string[] = [];

function scanDirectory(root: string, allowedExtensions: Set<string>, skipTests: boolean, checkLayoutFixtures = false): boolean {
  if (!statSync(root, { throwIfNoEntry: false })) return false;
  const entries = readdirSync(root, { withFileTypes: true });
  for (const entry of entries) {
    if (skipTests && entry.isDirectory() && entry.name === '__tests__') continue;
    const path = join(root, entry.name);
    if (entry.isDirectory()) {
      scanDirectory(path, allowedExtensions, skipTests, checkLayoutFixtures);
      continue;
    }
    if (!entry.isFile() || !allowedExtensions.has(extname(entry.name).toLowerCase())) continue;
    const contents = readFileSync(path, 'utf8');
    for (const line of findFictionalTrueMarkers(contents)) {
      violations.push(`${relative(process.cwd(), path)}:${line} contains fictional: true`);
    }
    if (checkLayoutFixtures) {
      for (const marker of findLayoutFixtureMarkers(contents)) {
        layoutFixtureViolations.push(`${relative(process.cwd(), path)} contains WO-06 fixture marker ${marker}`);
      }
    }
  }
  return true;
}

const scannedProductionRoots = ['src/data', 'public/data']
  .map((root) => scanDirectory(join(process.cwd(), root), DATA_EXTENSIONS, true))
  .some(Boolean);
const scannedBuild = scanDirectory(join(process.cwd(), 'dist'), BUILD_EXTENSIONS, false, true);

if (!scannedProductionRoots) {
  console.error('No production data directory was found to validate.');
  process.exitCode = 1;
} else if (violations.length > 0 || layoutFixtureViolations.length > 0) {
  const messages = [
    ...(violations.length ? [`Fictional production data is blocked:\n${violations.join('\n')}`] : []),
    ...(layoutFixtureViolations.length ? [`Fictional layout fixture is present in dist:\n${layoutFixtureViolations.join('\n')}`] : []),
  ];
  console.error(messages.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Fictional-data scan passed (production data${scannedBuild ? ' and dist build' : ''}); WO-06 fixture is excluded.`);
}
