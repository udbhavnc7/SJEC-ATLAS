/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_MAP_STYLE_LIGHT?: string;
  readonly VITE_MAP_STYLE_DARK?: string;
  readonly VITE_MAP_STYLE_SATELLITE?: string;
  readonly VITE_PUBLIC_BASE_URL?: string;
  readonly VITE_DATA_SOURCE?: string;
  readonly VITE_FEATURE_FLAGS?: string;
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
