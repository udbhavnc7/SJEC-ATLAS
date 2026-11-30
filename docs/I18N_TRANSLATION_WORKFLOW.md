# Translation catalog workflow

The interface uses source phrases as message keys. English is the complete fallback catalog. Hindi, Kannada, and Malayalam are draft catalogs: translated copy can be shown, but the interface marks the catalog as a draft and reports remaining English fallback. Tulu and Konkani remain English-only until a native speaker reviews and signs off on their wording.

## Check and export

```sh
npm run i18n:check
npm run i18n:export -- --format csv --out translations.csv
npm run i18n:export -- --format json --out translations.json
```

The export includes message rows and one place row per supported locale. Place rows contain the display name, script, aliases, and the `gen`, `dat`, and `loc` inflection slots. Empty cells mean the app should use its English fallback. Keep the row `kind`, `key`, and `locale` values unchanged.

## Import

```sh
npm run i18n:import -- --locale hi --file translations.csv
npm run i18n:import -- --locale kn --file translations.json
```

Imports only apply rows for the selected locale. An empty message value removes that translation so it falls back to English. Place aliases use a JSON string array, for example `["Main library"]`. Imported copy remains draft; the import command never promotes Hindi, Kannada, or Malayalam catalogs to reviewed status.

Tulu and Konkani require a native reviewer sign-off:

```sh
npm run i18n:import -- --locale tcy --file reviewed-tulu.csv --reviewed-by "Reviewer name"
npm run i18n:import -- --locale kok --file reviewed-konkani.json --reviewed-by "Reviewer name"
```

The reviewer name is recorded in the catalog and the strings are activated only after that explicit command. Place names, aliases, and case slots are displayed by the app only when their per-locale `reviewStatus` is `native_reviewed`. Do not mark generated or unverified wording as reviewed.

`i18n:check` verifies source message coverage, translation keys and placeholders, review-gated Tulu/Konkani content, valid place IDs, non-empty reviewed names/scripts, and any place-case slots referenced by route templates.
