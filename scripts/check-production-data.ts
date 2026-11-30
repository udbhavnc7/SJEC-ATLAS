import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { findFictionalTrueMarkers } from './lib/fictionalDataGuard';

const DATA_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.json', '.yaml', '.yml']);
const BUILD_EXTENSIONS = new Set(['.js', '.html', '.json', '.css', '.webmanifest']);
const violations: string[] = [];

function scanDirectory(root: string, allowedExtensions: Set<string>, skipTests: boolean): boolean {
  if (!statSync(root, { throwIfNoEntry: false })) return false;
  const entries = readdirSync(root, { withFileTypes: true });
  for (const entry of entries) {
    if (skipTests && entry.isDirectory() && entry.name === '__tests__') continue;
    const path = join(root, entry.name);
    if (entry.isDirectory()) {
      scanDirectory(path, allowedExtensions, skipTests);
      continue;
    }
    if (!entry.isFile() || !allowedExtensions.has(extname(entry.name).toLowerCase())) continue;
    const contents = readFileSync(path, 'utf8');
    for (const line of findFictionalTrueMarkers(contents)) {
      violations.push(`${relative(process.cwd(), path)}:${line} contains fictional: true`);
    }
  }
  return true;
}

const scannedProductionRoots = ['src/data', 'public/data']
  .map((root) => scanDirectory(join(process.cwd(), root), DATA_EXTENSIONS, true))
  .some(Boolean);
const scannedBuild = scanDirectory(join(process.cwd(), 'dist'), BUILD_EXTENSIONS, false);

if (!scannedProductionRoots) {
  console.error('No production data directory was found to validate.');
  process.exitCode = 1;
} else if (violations.length > 0) {
  console.error(`Fictional production data is blocked:\n${violations.join('\n')}`);
  process.exitCode = 1;
} else {
  console.log(`Fictional-data scan passed (production data${scannedBuild ? ' and dist build' : ''}).`);
}
