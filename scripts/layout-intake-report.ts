import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { generateLayoutOutputs } from '../src/engines/layouts/intakeReport';
import { routeNodes } from '../src/data/routeGraph';
import { readLayoutFile } from './lib/layoutFiles';

const input = process.argv[2] ?? 'fixtures/layouts/fictional_admin_to_sanjosh.layout.yaml';
const outputRoot = resolve(process.argv[3] ?? 'generated');
const { layout, result } = readLayoutFile(input);
if (!layout) {
  console.error(result.issues.map(({ code, path, message }) => `${code} ${path}: ${message}`).join('\n'));
  process.exit(1);
}
if (!result.valid) {
  console.error('Layout has blocking validation errors; no route graph or instructions were written.');
  console.error(result.issues.filter(({ severity }) => severity === 'error').map(({ code, path, message }) => `${code} ${path}: ${message}`).join('\n'));
  process.exit(1);
}
const outputs = generateLayoutOutputs(layout, result.issues, undefined, routeNodes.filter((node) => node.environment === 'outdoor'));
const slug = layout.building.id.replace(/[^a-zA-Z0-9_-]/g, '_');
const files: Array<[string, string]> = [
  [`${outputRoot}/graph/${slug}.graph.json`, JSON.stringify(outputs.graph, null, 2)],
  [`${outputRoot}/reports/${slug}.intake.md`, outputs.reportMarkdown],
  ...outputs.instructions.map((instruction) => [
    `${outputRoot}/instructions/${instruction.routeId.replace(/[^a-zA-Z0-9_-]/g, '_')}.en.json`,
    JSON.stringify(instruction, null, 2),
  ] as [string, string]),
];
for (const [path, contents] of files) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${contents}\n`, 'utf8');
  console.log(`Wrote ${path}`);
}
console.log(`Intake report generated from ${basename(input)} (${result.issues.filter(({ severity }) => severity === 'warning').length} warning(s)).`);
