import { readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ts from 'typescript';
import { places } from '../src/data/places.ts';
import type { CampusPlace, PlaceCaseSlot, PlaceLocale } from '../src/types/atlas.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const catalogueDirectory = resolve(root, 'src/ui-v2/i18n/catalogues');
const placeLocalizationFile = resolve(root, 'src/data/place-localizations.json');
const locales: PlaceLocale[] = ['en', 'hi', 'kn', 'ml', 'tcy', 'kok'];
const caseSlots: PlaceCaseSlot[] = ['gen', 'dat', 'loc'];
const htmlEntities: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©',
  ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', mdash: '—', ndash: '–', hellip: '…',
};

interface CatalogueFile {
  locale: PlaceLocale;
  reviewStatus: 'source' | 'draft' | 'not_started' | 'native_reviewed';
  reviewedBy?: string;
  messages: Record<string, string>;
}

interface ExportRow {
  kind: 'message' | 'place';
  key: string;
  source: string;
  locale: PlaceLocale;
  value: string;
  script?: string;
  transliteration?: string;
  pronunciation?: string;
  aliases?: string;
  gen?: string;
  dat?: string;
  loc?: string;
  reviewStatus: string;
}

function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, name: string) => {
    const isHex = name.startsWith('#x') || name.startsWith('#X');
    if (isHex || name.startsWith('#')) {
      const codepoint = Number.parseInt(name.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      return Number.isSafeInteger(codepoint) && codepoint >= 0 && codepoint <= 0x10ffff
        ? String.fromCodePoint(codepoint)
        : entity;
    }
    return htmlEntities[name] ?? entity;
  });
}

async function listSourceFiles(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const fullPath = resolve(folder, entry.name);
    if (entry.isDirectory()) return listSourceFiles(fullPath);
    return entry.isFile() && entry.name.endsWith('.tsx') && !entry.name.endsWith('.test.tsx') ? [fullPath] : [];
  }));
  return nested.flat();
}

function literalString(node: ts.Expression): string | undefined {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isJsxExpression(node) && node.expression && (ts.isStringLiteral(node.expression) || ts.isNoSubstitutionTemplateLiteral(node.expression))) {
    return node.expression.text;
  }
  return undefined;
}

async function extractMessageKeys(): Promise<string[]> {
  const keys = new Set<string>();
  const files = await listSourceFiles(resolve(root, 'src'));
  for (const file of files) {
    const source = await readFile(file, 'utf8');
    const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && node.expression.getText(sourceFile) === 'translate' && node.arguments[0]) {
        const sourceText = literalString(node.arguments[0]);
        if (sourceText) keys.add(decodeHtmlEntities(sourceText));
      }
      if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) {
        const tag = node.tagName.getText(sourceFile);
        if (tag === 'MessageText' || tag.endsWith('.MessageText')) {
          for (const attribute of node.attributes.properties) {
            if (!ts.isJsxAttribute(attribute) || attribute.name.getText(sourceFile) !== 'source' || !attribute.initializer) continue;
            const sourceText = literalString(attribute.initializer);
            if (sourceText) keys.add(decodeHtmlEntities(sourceText));
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
  }
  return [...keys].sort((a, b) => a.localeCompare(b));
}

async function findUnwrappedUiText(): Promise<string[]> {
  const findings: string[] = [];
  const files = await listSourceFiles(resolve(root, 'src'));
  for (const file of files) {
    const source = await readFile(file, 'utf8');
    const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (node: ts.Node) => {
      if (ts.isJsxText(node) && node.parent && (ts.isJsxElement(node.parent) || ts.isJsxFragment(node.parent))) {
        const parent = node.parent;
        const isMessageText = ts.isJsxElement(parent) && parent.openingElement.tagName.getText(sourceFile) === 'MessageText';
        const phrase = decodeHtmlEntities(node.text).trim();
        if (!isMessageText && /[\p{L}\p{N}]/u.test(phrase)) {
          const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
          findings.push(`${file.slice(root.length + 1)}:${line + 1}: ${phrase}`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sourceFile);
  }
  return findings;
}

async function readCatalogues(): Promise<Record<PlaceLocale, CatalogueFile>> {
  const entries = await Promise.all(locales.map(async (locale) => {
    const text = await readFile(resolve(catalogueDirectory, `${locale}.json`), 'utf8');
    return [locale, JSON.parse(text) as CatalogueFile] as const;
  }));
  return Object.fromEntries(entries) as Record<PlaceLocale, CatalogueFile>;
}

async function readPlaceLocalizations(): Promise<Record<string, CampusPlace['localization']>> {
  return JSON.parse(await readFile(placeLocalizationFile, 'utf8')) as Record<string, CampusPlace['localization']>;
}

async function syncEnglish(): Promise<void> {
  const english = await readFile(resolve(catalogueDirectory, 'en.json'), 'utf8');
  const catalogue = JSON.parse(english) as CatalogueFile;
  for (const key of await extractMessageKeys()) catalogue.messages[key] ??= key;
  catalogue.messages = Object.fromEntries(Object.entries(catalogue.messages).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(resolve(catalogueDirectory, 'en.json'), `${JSON.stringify(catalogue, null, 2)}\n`);
  process.stdout.write(`English catalogue synchronized: ${Object.keys(catalogue.messages).length} messages.\n`);
}

function getMessageParameters(source: string): string[] {
  return [...new Set([...source.matchAll(/\{\s*([\w.-]+)\s*(?:,|})/g)].map((match) => match[1]!))].sort();
}

function validatePlaceLocalizations(localizationMap: Record<string, CampusPlace['localization']>): string[] {
  const errors: string[] = [];
  const knownPlaceIds = new Set(places.map((place) => place.id));
  for (const [placeId, localization] of Object.entries(localizationMap)) {
    if (!knownPlaceIds.has(placeId)) errors.push(`Unknown place localization id: ${placeId}`);
    for (const locale of locales) {
      const status = localization?.reviewStatus?.[locale];
      const name = localization?.names?.[locale];
      if (status === 'native_reviewed' && (!name?.text.trim() || !name.script.trim())) {
        errors.push(`${placeId}/${locale} is native-reviewed but has no localized name and script.`);
      }
      for (const slot of caseSlots) {
        const inflection = localization?.inflections?.[locale]?.[slot];
        if (inflection !== undefined && !inflection.trim()) errors.push(`${placeId}/${locale}/${slot} must not be blank.`);
      }
    }
  }
  return errors;
}

async function checkCatalogues(): Promise<void> {
  const catalogues = await readCatalogues();
  const errors: string[] = [];
  const english = catalogues.en;
  const sourceKeys = await extractMessageKeys();
  for (const finding of await findUnwrappedUiText()) errors.push(`Wrap visible JSX copy in MessageText: ${finding}`);
  for (const key of sourceKeys) if (!(key in english.messages)) errors.push(`English catalogue is missing JSX message: ${key}`);
  for (const locale of locales) {
    const catalogue = catalogues[locale];
    if (catalogue.locale !== locale) errors.push(`${locale}.json locale does not match its filename.`);
    for (const [key, value] of Object.entries(catalogue.messages)) {
      if (!(key in english.messages)) errors.push(`${locale} has unknown message key: ${key}`);
      if (!value.trim()) errors.push(`${locale} has a blank translation for: ${key}`);
      const expected = getMessageParameters(english.messages[key] ?? key).join(',');
      const actual = getMessageParameters(value).join(',');
      if (expected !== actual) errors.push(`${locale} message placeholder mismatch: ${key} (${expected} → ${actual})`);
    }
  }
  for (const locale of ['tcy', 'kok'] as const) {
    const catalogue = catalogues[locale];
    if (Object.keys(catalogue.messages).length > 0 && catalogue.reviewStatus !== 'native_reviewed') {
      errors.push(`${locale} contains active messages before native-speaker review.`);
    }
  }
  const placeLocalizations = await readPlaceLocalizations();
  errors.push(...validatePlaceLocalizations(placeLocalizations));
  const routeSource = await readFile(resolve(root, 'src/engines/routing/directionTranslations.ts'), 'utf8');
  for (const match of routeSource.matchAll(/\{place_(gen|dat|loc):([^}]+)\}/g)) {
    const slot = match[1] as PlaceCaseSlot;
    const placeId = match[2]!.trim();
    if (!places.some((place) => place.id === placeId)) errors.push(`Route case slot references unknown place: ${placeId}`);
    for (const locale of locales) {
      if (locale === 'en') continue;
      const value = placeLocalizations[placeId]?.inflections?.[locale]?.[slot];
      if (!value || placeLocalizations[placeId]?.reviewStatus?.[locale] !== 'native_reviewed') {
        errors.push(`Route case slot ${placeId}/${locale}/${slot} needs native-reviewed inflection data.`);
      }
    }
  }
  if (errors.length) {
    process.stderr.write(`${errors.map((error) => `- ${error}`).join('\n')}\n`);
    process.exitCode = 1;
    return;
  }
  process.stdout.write(`i18n check passed: ${sourceKeys.length} UI messages, ${locales.length} locales, ${Object.keys(placeLocalizations).length} localized places.\n`);
}

function makeExportRows(catalogues: Record<PlaceLocale, CatalogueFile>, placeLocalizations: Record<string, CampusPlace['localization']>): ExportRow[] {
  const englishKeys = Object.keys(catalogues.en.messages).sort((a, b) => a.localeCompare(b));
  const messages = englishKeys.flatMap((key) => locales.map((locale): ExportRow => ({
    kind: 'message', key, source: catalogues.en.messages[key]!, locale,
    value: catalogues[locale].messages[key] ?? '', reviewStatus: catalogues[locale].reviewStatus,
  })));
  const placeRows = places.flatMap((place) => locales.map((locale): ExportRow => {
    const localization = placeLocalizations[place.id];
    const name = localization?.names?.[locale];
    return {
      kind: 'place', key: place.id, source: place.name, locale,
      value: name?.text ?? '', script: name?.script ?? '', transliteration: name?.transliteration ?? '',
      pronunciation: name?.pronunciation ?? '', aliases: JSON.stringify(localization?.aliases?.[locale] ?? []),
      gen: localization?.inflections?.[locale]?.gen ?? '', dat: localization?.inflections?.[locale]?.dat ?? '',
      loc: localization?.inflections?.[locale]?.loc ?? '', reviewStatus: localization?.reviewStatus?.[locale] ?? 'draft',
    };
  }));
  return [...messages, ...placeRows];
}

const csvColumns: (keyof ExportRow)[] = ['kind', 'key', 'source', 'locale', 'value', 'script', 'transliteration', 'pronunciation', 'aliases', 'gen', 'dat', 'loc', 'reviewStatus'];

function csvCell(value: string | undefined): string {
  const text = value ?? '';
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function toCsv(rows: ExportRow[]): string {
  return [csvColumns.join(','), ...rows.map((row) => csvColumns.map((column) => csvCell(row[column])).join(','))].join('\r\n');
}

function parseCsv(text: string): Record<string, string>[] {
  const records: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]!;
    if (quoted && character === '"' && text[index + 1] === '"') { cell += '"'; index += 1; }
    else if (character === '"') quoted = !quoted;
    else if (character === ',' && !quoted) { row.push(cell); cell = ''; }
    else if ((character === '\n' || character === '\r') && !quoted) {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      row.push(cell); records.push(row); row = []; cell = '';
    } else cell += character;
  }
  if (cell || row.length) { row.push(cell); records.push(row); }
  const [header = [], ...values] = records;
  return values.filter((value) => value.some(Boolean)).map((value) => Object.fromEntries(header.map((key, index) => [key, value[index] ?? ''])));
}

function parseRows(contents: string): ExportRow[] {
  if (contents.trimStart().startsWith('[') || contents.trimStart().startsWith('{')) {
    const parsed = JSON.parse(contents) as { rows?: ExportRow[] } | ExportRow[];
    return Array.isArray(parsed) ? parsed : parsed.rows ?? [];
  }
  return parseCsv(contents) as unknown as ExportRow[];
}

function readFlag(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function exportCatalogues(): Promise<void> {
  const catalogues = await readCatalogues();
  const placeLocalizations = await readPlaceLocalizations();
  const rows = makeExportRows(catalogues, placeLocalizations);
  const format = readFlag('--format') ?? 'csv';
  const output = format === 'json'
    ? `${JSON.stringify({ schemaVersion: 1, rows }, null, 2)}\n`
    : `${toCsv(rows)}\r\n`;
  const destination = readFlag('--out');
  if (destination) {
    const file = resolve(root, destination);
    await writeFile(file, output);
    process.stdout.write(`Wrote ${rows.length} ${format.toUpperCase()} translation rows to ${file}.\n`);
  } else process.stdout.write(output);
}

async function importCatalogues(): Promise<void> {
  const locale = readFlag('--locale') as PlaceLocale | undefined;
  const sourceFile = readFlag('--file');
  const reviewer = readFlag('--reviewed-by')?.trim();
  if (!locale || !locales.includes(locale) || !sourceFile) throw new Error('Use --locale <code> --file <CSV or JSON export>.');
  if ((locale === 'tcy' || locale === 'kok') && !reviewer) {
    throw new Error('Tulu and Konkani imports require --reviewed-by <native reviewer> before they can be activated.');
  }
  const rows = parseRows(await readFile(resolve(root, sourceFile), 'utf8')).filter((row) => row.locale === locale);
  const catalogues = await readCatalogues();
  const placeLocalizations = await readPlaceLocalizations();
  const knownKeys = new Set(Object.keys(catalogues.en.messages));
  const knownPlaces = new Set(places.map((place) => place.id));
  for (const row of rows) {
    if (row.kind === 'message' && !knownKeys.has(row.key)) throw new Error(`Unknown message key: ${row.key}`);
    if (row.kind === 'place' && !knownPlaces.has(row.key)) throw new Error(`Unknown place id: ${row.key}`);
  }
  for (const row of rows) {
    if (row.kind === 'message') {
      if (row.value.trim()) catalogues[locale].messages[row.key] = row.value;
      else delete catalogues[locale].messages[row.key];
      continue;
    }
    const localization = placeLocalizations[row.key] ?? {};
    const names = { ...localization.names };
    const aliases = { ...localization.aliases };
    const inflections = { ...localization.inflections };
    if (row.value.trim()) {
      names[locale] = {
        text: row.value,
        script: row.script?.trim() || ({ en: 'Latin', hi: 'Devanagari', kn: 'Kannada', ml: 'Malayalam', tcy: 'Kannada', kok: 'Kannada' } satisfies Record<PlaceLocale, string>)[locale],
        ...(row.transliteration?.trim() ? { transliteration: row.transliteration.trim() } : {}),
        ...(row.pronunciation?.trim() ? { pronunciation: row.pronunciation.trim() } : {}),
      };
    } else delete names[locale];
    if (row.aliases !== undefined) {
      const parsedAliases: unknown = row.aliases.trim() ? JSON.parse(row.aliases) : [];
      if (!Array.isArray(parsedAliases) || parsedAliases.some((item) => typeof item !== 'string' || !item.trim())) throw new Error(`Aliases for ${row.key}/${locale} must be a JSON string array.`);
      if (parsedAliases.length) aliases[locale] = parsedAliases as string[];
      else delete aliases[locale];
    }
    const importedInflections = Object.fromEntries(caseSlots.flatMap((slot) => row[slot]?.trim() ? [[slot, row[slot]!.trim()]] : []));
    if (Object.keys(importedInflections).length) inflections[locale] = { ...inflections[locale], ...importedInflections };
    else delete inflections[locale];
    const hasLocaleCopy = Boolean(names[locale] || aliases[locale]?.length || inflections[locale] && Object.keys(inflections[locale]!).length);
    const reviewStatus = { ...localization.reviewStatus };
    if (hasLocaleCopy) reviewStatus[locale] = reviewer ? 'native_reviewed' : 'draft';
    else delete reviewStatus[locale];
    const nextLocalization: NonNullable<CampusPlace['localization']> = { ...localization, names, aliases, inflections, reviewStatus };
    if (!Object.keys(names).length) delete nextLocalization.names;
    if (!Object.keys(aliases).length) delete nextLocalization.aliases;
    if (!Object.keys(inflections).length) delete nextLocalization.inflections;
    if (!Object.keys(reviewStatus).length) delete nextLocalization.reviewStatus;
    if (!Object.keys(nextLocalization).length) delete placeLocalizations[row.key];
    else placeLocalizations[row.key] = nextLocalization;
  }
  // Imports always remain drafts; a native reviewer must approve the source files explicitly.
  if (locale !== 'en' && locale !== 'tcy' && locale !== 'kok') catalogues[locale].reviewStatus = 'draft';
  if (locale === 'tcy' || locale === 'kok') {
    catalogues[locale].reviewStatus = 'native_reviewed';
    catalogues[locale].reviewedBy = reviewer;
  }
  await writeFile(resolve(catalogueDirectory, `${locale}.json`), `${JSON.stringify(catalogues[locale], null, 2)}\n`);
  await writeFile(placeLocalizationFile, `${JSON.stringify(placeLocalizations, null, 2)}\n`);
  process.stdout.write(`Imported ${rows.length} rows for ${locale}${reviewer ? `; reviewer: ${reviewer}.` : '; catalog text remains draft.'}\n`);
}

async function main(): Promise<void> {
  const command = process.argv[2];
  if (command === 'sync-en') await syncEnglish();
  else if (command === 'check') await checkCatalogues();
  else if (command === 'export') await exportCatalogues();
  else if (command === 'import') await importCatalogues();
  else throw new Error('Use one of: sync-en, check, export, import.');
}

await main();
