export const FEATURE_FLAG_NAMES = [
  'ui_v2',
  'scene3d',
  'voice',
  'walk_mode',
  'rain_routes',
] as const;

export type FeatureFlagName = (typeof FEATURE_FLAG_NAMES)[number];
export type FeatureFlagSet = Record<FeatureFlagName, boolean>;
export type FeatureFlagOverrides = Partial<FeatureFlagSet>;

export const FEATURE_FLAG_STORAGE_KEY = 'atlas.v2.flags';

const DEFAULT_FLAGS: FeatureFlagSet = {
  ui_v2: false,
  scene3d: false,
  voice: false,
  walk_mode: false,
  rain_routes: false,
};

const FLAG_NAME_SET = new Set<string>(FEATURE_FLAG_NAMES);

function isFeatureFlagName(value: string): value is FeatureFlagName {
  return FLAG_NAME_SET.has(value);
}

function parseFlagList(value: string | undefined): FeatureFlagOverrides {
  const overrides: FeatureFlagOverrides = {};
  for (const rawToken of value?.split(',') ?? []) {
    const token = rawToken.trim();
    if (!token) continue;
    const enabled = !token.startsWith('-') && !token.startsWith('!');
    const name = enabled ? token : token.slice(1);
    if (isFeatureFlagName(name)) overrides[name] = enabled;
  }
  return overrides;
}

export function parseStoredFeatureFlagOverrides(value: string | null | undefined): FeatureFlagOverrides {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const overrides: FeatureFlagOverrides = {};
    for (const [name, enabled] of Object.entries(parsed)) {
      if (isFeatureFlagName(name) && typeof enabled === 'boolean') {
        overrides[name] = enabled;
      }
    }
    return overrides;
  } catch {
    return {};
  }
}

export interface ResolveFeatureFlagsOptions {
  defaults?: FeatureFlagOverrides;
  environment?: string;
  search?: string;
  stored?: string | null;
}

/** Resolve flags with explicit precedence: defaults < build env < local storage < URL query. */
export function resolveFeatureFlags(options: ResolveFeatureFlagsOptions = {}): FeatureFlagSet {
  const flags: FeatureFlagSet = { ...DEFAULT_FLAGS, ...options.defaults };
  Object.assign(flags, parseFlagList(options.environment));
  Object.assign(flags, parseStoredFeatureFlagOverrides(options.stored));

  const params = new URLSearchParams(options.search ?? '');
  for (const queryValue of params.getAll('flags')) {
    Object.assign(flags, parseFlagList(queryValue));
  }
  return flags;
}

function readStoredOverrides(): string | null {
  try {
    return typeof window === 'undefined'
      ? null
      : window.localStorage.getItem(FEATURE_FLAG_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getFeatureFlags(search?: string): FeatureFlagSet {
  return resolveFeatureFlags({
    environment: import.meta.env.VITE_FEATURE_FLAGS,
    search: search ?? (typeof window === 'undefined' ? '' : window.location.search),
    stored: readStoredOverrides(),
  });
}

export function isFeatureEnabled(name: FeatureFlagName, search?: string): boolean {
  return getFeatureFlags(search)[name];
}

export function setFeatureFlagOverride(name: FeatureFlagName, enabled: boolean): void {
  try {
    const current = parseStoredFeatureFlagOverrides(readStoredOverrides());
    window.localStorage.setItem(
      FEATURE_FLAG_STORAGE_KEY,
      JSON.stringify({ ...current, [name]: enabled })
    );
  } catch {
    // QA overrides are optional; storage restrictions leave build/query defaults usable.
  }
}

export function clearFeatureFlagOverrides(): void {
  try {
    window.localStorage.removeItem(FEATURE_FLAG_STORAGE_KEY);
  } catch {
    // QA overrides are optional; storage restrictions leave build/query defaults usable.
  }
}
