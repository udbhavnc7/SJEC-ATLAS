import { readdirSync, statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { readLayoutFile } from './lib/layoutFiles';

const args = process.argv.slice(2);
const production = args.includes('--production');
const inputs = args.filter((arg) => !arg.startsWith('--'));
const targets = inputs.length ? inputs : ['fixtures/layouts/fictional_admin_to_sanjosh.layout.yaml'];
const options = { production };
const files = targets.flatMap((target) => {
  const absolute = resolve(target);
  if (!statSync(absolute, { throwIfNoEntry: false })) throw new Error(`Layout input does not exist: ${target}`);
  if (!statSync(absolute).isDirectory()) return [absolute];
  return readdirSync(absolute).filter((name) => ['.yaml', '.yml', '.json'].includes(extname(name).toLowerCase())).map((name) => resolve(absolute, name));
});

let failed = false;
for (const file of files) {
  try {
    const { layout, result } = readLayoutFile(file, options);
    console.log(`${result.valid ? 'PASS' : 'FAIL'} ${file}${layout ? ` — ${layout.building.id}` : ''}`);
    for (const issue of result.issues) {
      console.log(`  ${issue.severity.toUpperCase()} ${issue.code} ${issue.path}: ${issue.message}`);
    }
    if (!result.valid) failed = true;
  } catch (error) {
    failed = true;
    console.error(`FAIL ${file}: ${error instanceof Error ? error.message : String(error)}`);
  }
}
if (!files.length) {
  console.error('No layout files found.');
  process.exitCode = 1;
} else if (failed) {
  process.exitCode = 1;
} else {
  console.log(`Validated ${files.length} layout file(s).`);
}
