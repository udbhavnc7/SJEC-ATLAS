import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

interface SourceMessage {
  context: string;
  en: string | null;
  hi: string | null;
  kn: string | null;
  ml: string | null;
  tcy: string | null;
  kok: string | null;
}

interface SourcePack {
  meta: { review_status: Record<'en' | 'hi' | 'kn' | 'ml', string> };
  messages: Record<string, SourceMessage>;
}

const root = process.cwd();
const source = JSON.parse(readFileSync(resolve(root, 'templates/voice_phrase_pack.template.json'), 'utf8')) as SourcePack;

for (const language of ['en', 'hi', 'kn', 'ml'] as const) {
  const messages = Object.fromEntries(
    Object.entries(source.messages)
      .filter(([, message]) => typeof message[language] === 'string')
      .map(([key, message]) => [key, message[language]])
  );
  const target = resolve(root, `src/features/voice/i18n/messages.${language}.json`);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, `${JSON.stringify({ language, reviewStatus: source.meta.review_status[language], messages }, null, 2)}\n`, 'utf8');
  console.log(`${language}: ${Object.keys(messages).length} route messages → ${target}`);
}
